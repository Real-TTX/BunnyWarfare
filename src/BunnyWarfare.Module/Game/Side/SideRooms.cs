using BunnyWarfare.Data;
using Microsoft.AspNetCore.SignalR;

namespace BunnyWarfare.Game;

/// <summary>
/// A bounded pool of ephemeral 2D rooms. State changes and snapshot creation are serialized,
/// while SignalR writes run outside the simulation. No frame or cut list is stored in the database.
/// </summary>
public sealed class SideRooms(IHubContext<SideHub> hub, ILogger<SideRooms> log)
{
    private readonly Lock _gate = new();
    private readonly Dictionary<Guid, SideRoom> _rooms = [];
    private readonly Dictionary<Guid, Task> _writes = [];

    public (long[] Players, int Running) Stats()
    {
        lock (_gate)
            return (_rooms.Values.SelectMany(r => r.Players).Distinct().ToArray(), _rooms.Values.Count(r => r.Status == "running"));
    }

    public SideRoomDto[] ListRooms()
    {
        lock (_gate)
            return _rooms.Values.Where(r => r.IsPublic && r.Status != "over")
                .OrderBy(r => r.Status != "lobby").Select(r => r.Snapshot()).ToArray();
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

public sealed class SideTicker(SideRooms rooms) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(50));
        while (await timer.WaitForNextTickAsync(stoppingToken))
            rooms.Tick(DateTime.UtcNow);
    }
}
