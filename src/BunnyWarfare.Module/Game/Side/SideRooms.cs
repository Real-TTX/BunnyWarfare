using BunnyWarfare.Business;
using BunnyWarfare.Data;
using Microsoft.AspNetCore.SignalR;

namespace BunnyWarfare.Game;

/// <summary>
/// State changes and snapshots are serialized. SignalR and PostgreSQL writes
/// run outside the simulation, with at most one writer of each kind per room.
/// </summary>
public sealed class SideRooms(IHubContext<SideHub> hub, ILogger<SideRooms> log, IServiceScopeFactory scopes)
{
    private readonly Lock _gate = new();
    private readonly Dictionary<Guid, SideRoom> _rooms = [];
    private readonly Dictionary<Guid, Task> _writes = [];

    private readonly Dictionary<Guid, Task> _saving = [];
    private readonly CancellationTokenSource _stopSaving = new();

    internal async Task RestoreAsync(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var now = DateTime.UtcNow;
        await SideMatchLogic.ExpireAsync(db, Actor.System, now, ct);
        var saved = await SideMatchLogic.LoadAsync(db, Actor.System, now, ct);
        foreach (var row in saved)
        {
            try
            {
                var checkpoint = SideMatchLogic.Read(row);
                if (checkpoint.Closed) continue;
                var room = new SideRoom(checkpoint, now);
                lock (_gate) _rooms.TryAdd(room.Token, room);
            }
            catch (Exception e)
            {
                log.LogError(e, "Could not restore 2D checkpoint {Id}", row.Id);
            }
        }
        log.LogInformation("Restored {Count} 2D rooms", _rooms.Count);
    }

    internal async Task CleanupAsync(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await SideMatchLogic.ExpireAsync(db, Actor.System, DateTime.UtcNow, ct);
    }

    public (long[] Players, int Running) Stats()
    {
        lock (_gate)
            return (_rooms.Values.SelectMany(r => r.Players).Distinct().ToArray(), _rooms.Values.Count(r => r.Status == "running" && !r.Paused));
    }

    public SideRoomDto[] ListRooms(long playerId = 0)
    {
        lock (_gate)
            return _rooms.Values.Where(r => r.Status != "over" && (r.Mine(playerId) || r.IsPublic && !r.Paused))
                .OrderByDescending(r => r.Mine(playerId)).ThenBy(r => r.Status != "lobby").Select(r => r.Snapshot()).ToArray();
    }

    // One room per connection. Never take the connection id or player id from a command payload.
    private SideRoom? Find(string connection) => _rooms.Values.FirstOrDefault(r => r.Contains(connection));

    internal async Task<SideRoomDto> CreateAsync(Player player, string connection, string map, int count, int size, int seconds, bool isPublic)
    {
        SideRoomDto result;
        Task delivery;
        lock (_gate)
        {
            if (_rooms.Count >= 64) throw new HubException("Alle 2D-Räume sind belegt. Versuche es gleich noch einmal.");
            if (Find(connection) is not null) throw new HubException("Verlasse zuerst deine aktuelle Partie.");
            if (_rooms.Values.Any(r => r.HostId == player.Id)) throw new HubException("Du bist bereits Gastgeber einer 2D-Partie.");
            var room = new SideRoom(player, connection, map, count, size, seconds, isPublic, DateTime.UtcNow);
            _rooms.Add(room.Token, room);
            result = room.Snapshot();
            delivery = Flush(room);
        }
        await delivery;
        return result;
    }

    internal async Task<SideRoomDto> JoinAsync(Player player, string connection, string token)
    {
        SideRoomDto result;
        Task delivery;
        lock (_gate)
        {
            if (!Guid.TryParse(token, out var guid) || !_rooms.TryGetValue(guid, out var room))
                throw new HubException("Diese 2D-Partie wurde beendet oder existiert nicht.");
            if (Find(connection) is { } current && current != room) throw new HubException("Verlasse zuerst deine aktuelle Partie.");
            room.Join(player, connection, DateTime.UtcNow);
            result = room.Snapshot(full: true);
            delivery = Flush(room);
        }
        await delivery;
        return result;
    }

    internal Task DeferAsync(string connection)
    {
        lock (_gate)
        {
            var room = Current(connection);
            if (!room.Paused) throw new HubException("Die Partie läuft bereits wieder.");
            room.Leave(connection, disconnected: true, DateTime.UtcNow);
            return Flush(room);
        }
    }

    internal SideRoomDto Sync(string connection)
    {
        lock (_gate) return Current(connection).Snapshot(full: true);
    }

    private SideRoom Current(string connection) => Find(connection) ?? throw new HubException("Du bist in keiner 2D-Partie.");

    internal Task Apply(string connection, Action<SideRoom> command)
    {
        lock (_gate)
        {
            var room = Current(connection);
            command(room);
            return Flush(room);
        }
    }

    internal Task LeaveAsync(string connection, bool disconnected)
    {
        lock (_gate)
        {
            if (Find(connection) is not { } room) return Task.CompletedTask;
            room.Leave(connection, disconnected, DateTime.UtcNow);
            return Flush(room);
        }
    }

    internal void Tick(DateTime now)
    {
        lock (_gate)
        {
            if (_rooms.Count == 0) return;
            foreach (var room in _rooms.Values.ToArray())
            {
                try
                {
                    var idle = !_writes.TryGetValue(room.Token, out var delivery) || delivery.IsCompleted;
                    room.Tick(now, publish: idle);
                }
                catch (Exception ex)
                {
                    log.LogError(ex, "2D simulation failed in round {Room}", room.Token);
                    room.Close("Diese 2D-Partie musste wegen eines Fehlers beendet werden.");
                }
                _ = Flush(room);
            }
        }
    }

    private Task Flush(SideRoom room)
    {
        if (room.Dirty && !_saving.ContainsKey(room.Token))
            _saving[room.Token] = SaveLoopAsync(room);
        return SendUpdates(room);
    }

    // Coalesce changes made during a write. Never persist an old frame over a newer
    // checkpoint, and never let a slow disk stall the game loop or a different room.
    private async Task SaveLoopAsync(SideRoom room)
    {
        await Task.Yield();
        var retry = 1;
        while (!_stopSaving.IsCancellationRequested)
        {
            SideCheckpoint checkpoint;
            lock (_gate)
            {
                if (!room.Dirty)
                {
                    _saving.Remove(room.Token);
                    return;
                }
                checkpoint = room.Capture(DateTime.UtcNow);
            }

            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var result = await SideMatchLogic.SaveAsync(db, Actor.System, checkpoint);
                lock (_gate)
                {
                    room.Committed(checkpoint.Round, result);
                    _ = SendUpdates(room);
                }
                retry = 1;
            }
            catch (Exception e)
            {
                log.LogError(e, "Saving a 2D checkpoint failed. Retrying in {Delay}s", retry);
                lock (_gate)
                {
                    room.MarkUnsaved();
                    _ = SendUpdates(room);
                }
                await Task.Delay(TimeSpan.FromSeconds(retry), _stopSaving.Token);
                retry = Math.Min(30, retry * 2);
            }
        }
    }

    internal Task CheckpointAsync(CancellationToken ct)
    {
        lock (_gate)
        {
            foreach (var room in _rooms.Values)
            {
                room.Dirty = true;
                _ = Flush(room);
            }
            return Task.WhenAll(_saving.Values).WaitAsync(ct);
        }
    }

    internal void StopSaving() => _stopSaving.Cancel();

    private Task SendUpdates(SideRoom room)
    {
        var previous = _writes.GetValueOrDefault(room.Token, Task.CompletedTask);
        if (room.Closed)
        {
            _rooms.Remove(room.Token);
            _writes.Remove(room.Token);
        }
        var batch = room.Drain();
        if (batch.Length == 0) return Task.CompletedTask;
        var delivery = DeliverAsync(previous, batch);
        if (!room.Closed) _writes[room.Token] = delivery;
        return delivery;
    }

    // Preserve ordering within this room without letting a slow device stop the timer of every game.
    private async Task DeliverAsync(Task previous, SideNotice[] batch)
    {
        await Task.Yield();
        try
        {
            await previous;
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
            foreach (var message in batch)
                await hub.Clients.Clients(message.Targets).SendAsync(message.Method, message.Payload, timeout.Token);
        }
        catch (OperationCanceledException) { }
        catch (Exception ex)
        {
            log.LogWarning(ex, "Delivery of a 2D update failed");
        }
    }
}

public sealed class SideTicker(SideRooms rooms, ILogger<SideTicker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(50));
        var nextCleanup = DateTime.UtcNow.AddHours(1);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            var now = DateTime.UtcNow;
            rooms.Tick(now);
            if (now < nextCleanup) continue;
            nextCleanup = now.AddHours(1);
            _ = ExpireAsync(stoppingToken);
        }
    }

    private async Task ExpireAsync(CancellationToken ct)
    {
        try { await rooms.CleanupAsync(ct); }
        catch (Exception e) when (!ct.IsCancellationRequested) { log.LogWarning(e, "2D save cleanup failed"); }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        await base.StopAsync(cancellationToken);
        try { await rooms.CheckpointAsync(cancellationToken); }
        finally { rooms.StopSaving(); }
    }
}
