using BunnyWarfare.Business;
using BunnyWarfare.Data;
using Microsoft.AspNetCore.SignalR;

namespace BunnyWarfare.Game;

public sealed record SideTeamDto(int Index, long? PlayerId, string Name, string Color, bool Connected, bool Bot, string Fur, string Outfit, string Face, int Wins, bool Surrendered,
    bool IsGuest, bool Substitute, int Xp, int Level, int Rank, int Kills, int Damage, int Placement, string[] Unlocks);
public sealed record SideFrameDto(string Token, int Round, long Seq, SideSnapshot State, SideEvent[] Events);
public sealed record SideRoomDto(string Token, string Map, int Count, int Size, int Seconds, bool IsPublic, long HostId, string HostName,
    string Status, SideTeamDto[] Teams, int Spectators, int Round, SideFrameDto? Frame, bool Saved, bool Paused, DateTime? ResumeAt, bool Settling, bool Rewarded);
public sealed record SideChatDto(string Token, string Name, string Text);
internal sealed record SideNotice(string[] Targets, string Method, object Payload);

/// <summary>One server-authoritative game. Only the server advances its clock and applies inputs.</summary>
internal sealed partial class SideRoom
{
    internal static readonly TimeSpan Grace = TimeSpan.FromSeconds(60);
    private static readonly string[] Colors = ["#fa564b", "#3999ff", "#23c890", "#cb77f8"];
    private static readonly string[] Bots = ["Möhrenklau", "Kohlköpfe", "Rübenbande"];
    private sealed class Seat(long? playerId, string name, Look look)
    {
        public long? PlayerId { get; } = playerId;
        public bool Bot => PlayerId is null || BeforeBot is not null;
        public bool IsGuest { get; set; }
        public SideScore? BeforeBot { get; set; }
        public string Name { get; } = name;
        public Look Look { get; } = look;
        public DateTime? OfflineSince { get; set; }
        public bool Surrendered { get; set; }
        public bool Retired { get; set; }
        public int Wins { get; set; }
        public bool Connected => !Retired && OfflineSince is null;
    }

    private readonly List<Seat> _seats = [];
    // Multiple tabs of one account share a single seat. Spectators never get a team mid-round.
    private readonly Dictionary<string, long> _peers = [];
    private readonly List<SideNotice> _pending = [];
    private readonly string _map;
    private readonly int _count, _size, _seconds;
    private DateTime _lastActivity, _lastTick;
    private int _round, _sentCuts;
    private long _seq;
    private SideGame? _game;

    public Guid Token { get; } = Guid.NewGuid();
    public bool IsPublic { get; }
    public bool Closed { get; private set; }
    public long HostId { get; private set; }
    public string Status { get; private set; } = "lobby";
    public IEnumerable<long> Players => _peers.Values;
    public bool Contains(string connection) => _peers.ContainsKey(connection);

    public SideRoom(Player host, string connection, string map, int count, int size, int seconds, bool isPublic, DateTime now)
    {
        if (map is not ("meadow" or "dusk" or "frost" or "city" or "mine" or "factory") || count is < 2 or > 4 || size is < 1 or > 2 || seconds is not (30 or 45 or 60))
            throw new HubException("Ungültige Einstellungen für die 2D-Partie.");
        (_map, _count, _size, _seconds, IsPublic, HostId) = (map, count, size, seconds, isPublic, host.Id);
        Join(host, connection, now);
    }

    public SideRoomDto Snapshot(bool full = false)
    {
        var scores = _game?.Scores();
        var teams = _seats.Select((t, i) =>
        {
            var score = scores?[i] ?? default;
            var reward = _rewards?[i];
            return new SideTeamDto(i, t.Retired || t.Bot ? null : t.PlayerId, t.Name, Colors[i], t.Connected,
                t.Bot, t.Look.Fur, t.Look.Outfit, t.Look.Face, t.Wins, t.Surrendered, t.IsGuest, t.BeforeBot.HasValue,
                reward?.Xp ?? 0, reward?.Level ?? 0, reward?.Rank ?? 0, score.Kills, score.Damage, score.Placement, reward?.Unlocks ?? []);
        }).ToArray();
        var watching = _peers.Values.Distinct().Count(id => Find(id) is null);
        var frame = full && _game is not null ? new SideFrameDto(Token.ToString(), _round, _seq, _game.Snapshot(0), []) : null;
        return new(Token.ToString(), _map, _count, _size, _seconds, IsPublic, HostId, _seats.First(t => t.PlayerId == HostId).Name,
            Status, teams, watching, _round, frame, Saved, Paused, _resumeAt, Settling, _rewards is not null);
    }

    public SideNotice[] Drain()
    {
        var messages = _pending.ToArray();
        _pending.Clear();
        return messages;
    }

    private void All(string method, object value)
    {
        if (_peers.Count > 0) _pending.Add(new([.. _peers.Keys], method, value));
    }

    private void Roster(DateTime now)
    {
        Dirty = true;
        _lastActivity = now;
        All("Room", Snapshot());
    }

    private Seat? Find(long id) => _seats.FirstOrDefault(t => t.PlayerId == id && !t.Retired && !t.Bot);

    public void Join(Player player, string connection, DateTime now)
    {
        if (Closed) throw new HubException("Diese 2D-Partie ist beendet.");
        if (_peers.ContainsKey(connection)) return;
        if (_peers.Count >= 32) throw new HubException("Hier schauen bereits zu viele Spieler zu.");
        var seat = Find(player.Id);
        if (seat is not null)
        {
            seat.OfflineSince = null;
            seat.IsGuest = player.IsGuest;
        }
        else if (Status == "lobby" && _seats.Count < _count)
            _seats.Add(new(player.Id, player.DisplayName, Look.Of(player)) { IsGuest = player.IsGuest });
        _peers.Add(connection, player.Id);
        if (Paused && seat != null) CheckReturn(now);
        Roster(now);
    }

    public void Leave(string connection, bool disconnected, DateTime now)
    {
        if (!_peers.Remove(connection, out var playerId)) return;
        if (Find(playerId) is { } seat && !_peers.ContainsValue(playerId))
        {
            if (disconnected)
            {
                seat.OfflineSince = now;
                if (_game is { CanAct: true } && _game.ActiveTeam == _seats.IndexOf(seat)) _game.Input("clear");
            }
            else Retire(seat);
        }
        if (Paused && !Closed) CheckReturn(now);
        if (!Closed) Roster(now);
    }

    private void Retire(Seat seat)
    {
        if (Status == "lobby") _seats.Remove(seat);
        else
        {
            if (Status == "running")
            {
                seat.Surrendered = true;
                _game!.Surrender(_seats.IndexOf(seat));
            }
            seat.Retired = true;
        }

        if (seat.PlayerId != HostId) return;
        var next = _seats.Where(s => !s.Bot && !s.Retired).OrderByDescending(s => s.Connected).FirstOrDefault();
        if (next is null) Close("Alle Spieler haben die Partie verlassen.");
        else HostId = next.PlayerId!.Value;
    }

    private void Host(long playerId, string phase)
    {
        if (HostId != playerId || Find(playerId)?.Connected != true) throw new HubException("Das kann nur der Gastgeber.");
        if (Status != phase) throw new HubException("Das ist jetzt nicht möglich.");
    }

    private Seat NewBot()
    {
        var name = Bots.First(n => !_seats.Any(s => s.Bot && s.Name == n));
        return new(null, name, Cosmetics.RandomLook(Random.Shared));
    }

    public void AddBot(long playerId, DateTime now)
    {
        Host(playerId, "lobby");
        if (_seats.Count >= _count) throw new HubException("Alle Plätze sind belegt.");
        _seats.Add(NewBot());
        Roster(now);
    }

    public void RemoveTeam(long playerId, int index, DateTime now)
    {
        Host(playerId, "lobby");
        if (index < 0 || index >= _seats.Count || _seats[index].PlayerId == HostId)
            throw new HubException("Dieses Team lässt sich nicht entfernen.");
        if (_seats[index].PlayerId is { } removed)
        {
            var ids = _peers.Where(p => p.Value == removed).Select(p => p.Key).ToArray();
            if (ids.Length > 0) _pending.Add(new(ids, "Closed", "Der Gastgeber hat dein Team entfernt."));
            foreach (var id in ids) _peers.Remove(id);
        }
        _seats.RemoveAt(index);
        Roster(now);
    }

    public void Start(long playerId, bool rematch, DateTime now)
    {
        Host(playerId, rematch ? "over" : "lobby");
        if (Settling) throw new HubException("Die Wertung wird noch gespeichert.");
        if (_seats.Count < 2) throw new HubException("Du brauchst noch ein zweites Team.");
        if (_seats.Any(t => !t.Connected && !t.Retired)) throw new HubException("Warte, bis alle Teams wieder verbunden sind.");
        for (var i = 0; i < _seats.Count; i++)
        {
            if (_seats[i].Retired) _seats[i] = NewBot();
            _seats[i].Surrendered = false;
        }

        _game = new SideGame(_map, _seats.Select(t => t.Bot).ToArray(), _size, _seconds, Random.Shared.Next());
        _round++;
        _rewards = null;
        Saved = false;
        _sentCuts = 0;
        _lastTick = now;
        Status = "running";
        Roster(now);
        Frame();
    }

    public void Surrender(long playerId, DateTime now)
    {
        if (Paused || Status != "running" || Find(playerId) is not { Connected: true } seat)
            throw new HubException("Du spielst gerade nicht mit.");
        if (seat.Surrendered || _game!.Over) return;
        seat.Surrendered = true;
        _game.Surrender(_seats.IndexOf(seat));
        if (_game.Over)
        {
            Frame();
            Finish(now);
        }
        else Roster(now);
    }

    public void Input(long playerId, int turn, string action, double a, double b, string? weapon, DateTime now)
    {
        if (Paused || _game is not { CanAct: true } game || Status != "running" || turn != game.Turn) return;
        var team = _seats[game.ActiveTeam];
        if (team.Bot || team.PlayerId != playerId || !team.Connected) throw new HubException("Du bist nicht am Zug.");
        if (!double.IsFinite(a) || !double.IsFinite(b)) throw new HubException("Ungültige Eingabe.");
        switch (action)
        {
            case "axes" when Math.Abs(a) <= 1 && Math.Abs(b) <= 1:
            case "jump" or "charge" or "release" or "cancel" or "clear" or "skip":
            case "aim" when Math.Abs(a) <= 4096 && Math.Abs(b) <= 4096:
            case "adjust" when Math.Abs(a) <= 180:
            case "select" when weapon is "carrot" or "beet" or "cabbage" or "drill":
                game.Input(action, a, b, weapon);
                if (action is "release" or "skip" or "jump" or "select") Dirty = true;
                _lastActivity = now;
                break;
            default:
                throw new HubException("Ungültige Eingabe.");
        }
    }

    public void Chat(Player player, string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return;
        if (text.Length > 240) throw new HubException("Die Nachricht darf höchstens 240 Zeichen haben.");
        All("Chat", new SideChatDto(Token.ToString(), player.DisplayName, text.Trim()));
    }

    private void Frame()
    {
        var game = _game!;
        var frame = new SideFrameDto(Token.ToString(), _round, ++_seq, game.Snapshot(_sentCuts), game.DrainEvents());
        _sentCuts = game.CutCount;
        All("Frame", frame);
    }

    public void Tick(DateTime now, bool publish = true)
    {
        if (Paused)
        {
            if (now >= _recoverUntil) Close("Die gespeicherte Partie ist abgelaufen.");
            else CheckReturn(now);
            return;
        }
        foreach (var seat in _seats.Where(s => !s.Retired && now - s.OfflineSince >= Grace).ToArray())
        {
            Retire(seat);
            if (Closed) return;
            Roster(now);
        }

        if (now - _lastActivity >= TimeSpan.FromMinutes(Status == "running" ? 15 : 10))
        {
            Close("Die 2D-Partie wurde wegen Inaktivität beendet.");
            return;
        }
        if (Status != "running") return;
        var elapsed = Math.Clamp((now - _lastTick).TotalSeconds, 0, .25);
        _lastTick = now;
        var game = _game!;
        if (!game.Over && !_seats.Any(t => !t.Bot && t.Connected)) return;
        var cuts = game.CutCount;
        var turn = game.Turn;
        var fired = game.HasFired;
        if (!game.Over) game.Update(elapsed);
        if (now >= _nextSave || turn != game.Turn || cuts != game.CutCount || fired != game.HasFired) Dirty = true;
        // If a write is still pending, accumulate events and terrain edits for the next snapshot.
        if (!publish && !game.Over) return;
        Frame();
        if (game.Over) Finish(now);
    }

    private void Finish(DateTime now)
    {
        if (Status != "running") return;
        Status = "over";
        Paused = false;
        _resumeAt = null;
        if (_game!.Winner is { } winner) _seats[winner].Wins++;
        Roster(now);
    }

    public void Close(string reason)
    {
        if (_game?.Over == true) Finish(DateTime.UtcNow);
        Dirty = true;
        Closed = true;
        All("Closed", reason);
        _peers.Clear();
    }
}
