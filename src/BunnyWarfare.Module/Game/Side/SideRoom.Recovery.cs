using BunnyWarfare.Business;
using Microsoft.AspNetCore.SignalR;

namespace BunnyWarfare.Game;

// No connection IDs, chat or session credentials are included in the persisted room.
internal sealed record SavedSeat(long? PlayerId, string Name, Look Look, bool IsGuest, int Wins,
    bool Retired, bool Surrendered, SideScore? BeforeBot);
internal sealed record SideReward(int Xp, int Level, int Rank, string[] Unlocks);
internal sealed record SideCheckpoint(int Version, Guid Token, long Revision, DateTime ExpiresAt,
    string Map, int Count, int Size, int Seconds, bool IsPublic, long HostId, SavedSeat[] Seats,
    int Round, long Seq, string Status, SideGameSave? Game, SideReward?[]? Rewards, bool Closed);

internal sealed partial class SideRoom
{
    private long _revision;
    private DateTime _nextSave, _recoverUntil;
    private DateTime? _resumeAt;
    private SideReward?[]? _rewards;

    public bool Dirty { get; set; }
    public bool Saved { get; private set; }
    public bool Paused { get; private set; }
    private bool Settling => Status == "over" && _game?.HasFired == true && _rewards is null;

    public bool Mine(long id) => Find(id) != null;

    public SideCheckpoint Capture(DateTime now)
    {
        Dirty = false;
        _nextSave = now.AddSeconds(1);
        var expires = Paused ? _recoverUntil : Status == "running" ? now.AddDays(1) : now.AddMinutes(10);
        return new SideCheckpoint(1, Token, ++_revision, expires, _map, _count, _size, _seconds, IsPublic, HostId,
            _seats.Select(s => new SavedSeat(s.PlayerId, s.Name, s.Look, s.IsGuest, s.Wins, s.Retired, s.Surrendered, s.BeforeBot)).ToArray(),
            _round, _seq, Status, _game?.Save(), _rewards, Closed);
    }

    public void MarkUnsaved()
    {
        Dirty = true;
        if (!Saved) return;
        Saved = false;
        All("Room", Snapshot());
    }

    public void Committed(int round, SideReward?[]? rewards)
    {
        if (round != _round || Closed) return;
        var changed = !Saved || (_rewards is null && rewards is not null);
        Saved = true;
        _rewards ??= rewards;
        if (changed) All("Room", Snapshot());
    }

    public SideRoom(SideCheckpoint saved, DateTime now)
    {
        if (saved.Version != 1 || saved.Closed || saved.ExpiresAt <= now || saved.Seats.Length is < 1 or > 4 ||
            saved.Status is not ("lobby" or "running" or "over") || (saved.Game is null) != (saved.Status == "lobby") ||
            saved.Seats.All(t => t.PlayerId != saved.HostId || t.Retired || t.BeforeBot.HasValue) ||
            saved.Game is { } data && (data.Bots.Length != saved.Seats.Length || data.Map != saved.Map))
            throw new InvalidDataException("Invalid 2D room checkpoint.");
        Token = saved.Token;
        IsPublic = saved.IsPublic;
        HostId = saved.HostId;
        (_map, _count, _size, _seconds) = (saved.Map, saved.Count, saved.Size, saved.Seconds);
        _revision = saved.Revision;
        _round = saved.Round;
        _seq = saved.Seq;
        _rewards = saved.Rewards;
        _recoverUntil = saved.ExpiresAt;
        _lastActivity = _lastTick = now;
        Status = saved.Status;
        Saved = true;
        foreach (var t in saved.Seats)
        {
            _seats.Add(new Seat(t.PlayerId, t.Name, t.Look)
            {
                IsGuest = t.IsGuest, Retired = t.Retired, Wins = t.Wins, Surrendered = t.Surrendered, BeforeBot = t.BeforeBot,
                OfflineSince = t.PlayerId != null && !t.BeforeBot.HasValue ? now : null,
            });
        }
        if (saved.Game is null) return;
        _game = SideGame.Restore(saved.Game);
        // Never replay held keys, half-charged input or sounds from an old connection.
        if (_game.CanAct) _game.Input("clear");
        _game.DrainEvents();
        _sentCuts = _game.CutCount;
        if (_game.Over) Finish(now);
        else Paused = true;
        Dirty |= Settling;
    }

    private void CheckReturn(DateTime now)
    {
        if (_game!.Over)
        {
            Frame();
            Finish(now);
            return;
        }
        var returned = _seats.FirstOrDefault(t => !t.Bot && t.Connected);
        if (returned == null)
        {
            _resumeAt = null;
            return;
        }
        var scores = _game.Scores();
        if (!_seats.Where((s, i) => !s.Bot && !s.Retired && !s.Connected && scores[i].Placement == 0).Any())
        {
            ContinueRound(now);
            return;
        }
        _resumeAt ??= now + Grace;
        if (_resumeAt <= now && Find(HostId)?.Connected != true)
        {
            HostId = returned.PlayerId!.Value;
            Roster(now);
        }
    }

    public void Resume(long playerId, DateTime now)
    {
        Host(playerId, "running");
        if (!Paused || _resumeAt is null || _resumeAt > now)
            throw new HubException("Warte noch auf die anderen Teams.");
        var scores = _game!.Scores();
        for (var i = 0; i < _seats.Count; i++)
        {
            var seat = _seats[i];
            if (seat.Bot || seat.Connected || seat.Retired || scores[i].Placement != 0) continue;
            seat.BeforeBot = scores[i];
            seat.OfflineSince = null;
            _game.TakeOver(i);
        }
        ContinueRound(now);
    }

    private void ContinueRound(DateTime now)
    {
        Paused = false;
        _resumeAt = null;
        _lastTick = now;
        // The last returning client can receive this broadcast before its Join
        // response. Start the new stream with a self-contained terrain history.
        _sentCuts = 0;
        foreach (var seat in _seats.Where(t => t.OfflineSince != null)) seat.OfflineSince = now;
        Roster(now);
        Frame();
    }
}
