using BunnyWarfare.Business;
using BunnyWarfare.Data;
using BunnyWarfare.Game;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace BunnyWarfare.Tests;

public sealed class SidePersistenceTests
{
    private static Player Host => new() { Id = 81, DisplayName = "Mila" };
    private static Player Friend => new() { Id = 82, DisplayName = "Oskar", IsGuest = true };
    private static readonly DateTime Now = new(2026, 12, 17, 15, 0, 0, DateTimeKind.Utc);

    private static SideRoom Start()
    {
        var room = new SideRoom(Host, "left", "city", 2, 2, 60, false, Now);
        room.Join(Friend, "right", Now);
        room.Start(Host.Id, false, Now);
        return room;
    }

    private static void Hit(SideRoom room)
    {
        var state = room.Snapshot(true).Frame!.State;
        room.Input(Host.Id, 1, "adjust", 14.21 - state.Wind * .055 - state.Angle, 0, null, Now);
        room.Input(Host.Id, 1, "charge", 0, 0, null, Now);
        for (var i = 1; i <= 25; i++) room.Tick(Now.AddSeconds(i * .2));
        var after = room.Snapshot(true);
        Assert.Equal(2, after.Frame!.State.Turn);
        Assert.True(after.Teams[0].Damage > 0);
        Assert.NotEmpty(after.Frame.State.Cuts);
    }

    [Fact]
    public async Task PrivateRoomSurvivesFreshServiceProviderAndDeferPreservesTheTurn()
    {
        var db = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var original = Start();
        Hit(original);
        var save = original.Capture(DateTime.UtcNow);
        await using (var ctx = new AppDbContext(db))
            await SideMatchLogic.SaveAsync(ctx, Actor.System, save);

        var services = new ServiceCollection().AddLogging();
        services.AddSignalR();
        services.AddScoped(_ => new AppDbContext(db));
        services.AddSingleton<SideRooms>();
        await using var container = services.BuildServiceProvider();
        var rooms = container.GetRequiredService<SideRooms>();
        await rooms.RestoreAsync(CancellationToken.None);
        Assert.Empty(rooms.ListRooms(99));
        var found = Assert.Single(rooms.ListRooms(Host.Id));
        Assert.True(found.Paused && found.Saved);
        Assert.False(found.IsPublic);
        Assert.DoesNotContain(found.Teams, t => t.Connected);
        await rooms.JoinAsync(Host, "new", found.Token);
        await rooms.DeferAsync("new");
        rooms.Tick(DateTime.UtcNow.AddMinutes(70));
        var waiting = await rooms.JoinAsync(Friend, "other", found.Token);
        Assert.True(waiting.Paused);
        Assert.Equal(save.Game!.State.Remaining, waiting.Frame!.State.Remaining);
        var resumed = await rooms.JoinAsync(Host, "again", found.Token);
        Assert.False(resumed.Paused);
        Assert.Equal(save.Game.State.Cuts, resumed.Frame!.State.Cuts);
        Assert.Equal(save.Game.State.Bunnies, resumed.Frame.State.Bunnies);
        Assert.Equal(save.Game.State.Turn, resumed.Frame.State.Turn);
        await Assert.ThrowsAsync<HubException>(() => rooms.DeferAsync("again"));
        await rooms.CheckpointAsync(CancellationToken.None);
    }

    [Fact]
    public async Task SharedStatsAreCreditedOncePerRoundIncludingRetriesAndAReboot()
    {
        var opts = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var room = Start();
        Hit(room);
        var old = room.Capture(Now);
        room.Surrender(Friend.Id, Now.AddSeconds(6));
        var finished = room.Capture(Now);
        Assert.True(room.Snapshot().Settling);
        Assert.Throws<HubException>(() => room.Start(Host.Id, true, Now));
        await using (var db = new AppDbContext(opts))
        {
            db.Players.AddRange(Host, Friend);
            await db.SaveChangesAsync();
            var rewards = await SideMatchLogic.SaveAsync(db, Actor.System, finished);
            var winner = rewards![0]!;
            var score = finished.Game!.Scores[0];
            Assert.Equal(Cosmetics.XpForMatch(true, 1, score.Kills, score.Damage, false), winner.Xp);
            Assert.Equal(1, winner.Rank);
            Assert.Equal(0, rewards[1]!.Rank);
            Assert.NotEmpty(winner.Unlocks);
            Assert.True(winner.Level > 1);
            // Simulate a lost acknowledgement and a retried write with the next revision.
            await SideMatchLogic.SaveAsync(db, Actor.System, finished);
            await SideMatchLogic.SaveAsync(db, Actor.System, old);
            await SideMatchLogic.SaveAsync(db, Actor.System, room.Capture(Now));
        }
        await using var reopened = new AppDbContext(opts);
        var restored = new SideRoom(SideMatchLogic.Read(await reopened.SideMatches.SingleAsync()), Now);
        Assert.True(restored.Snapshot().Rewarded);
        Assert.False(restored.Snapshot().Settling);
        Assert.Equal(1, (await reopened.Players.SingleAsync(p => p.Id == Host.Id)).GamesWon);
        Assert.Equal(1, (await reopened.Players.SingleAsync(p => p.Id == Friend.Id)).GamesPlayed);
        restored.Join(Host, "a", Now);
        restored.Join(Friend, "b", Now);
        restored.Start(Host.Id, true, Now);
        Hit(restored);
        restored.Surrender(Friend.Id, Now.AddSeconds(6));
        await SideMatchLogic.SaveAsync(reopened, Actor.System, restored.Capture(Now));
        Assert.Equal(2, (await reopened.Players.SingleAsync(p => p.Id == Host.Id)).GamesWon);
        Assert.Equal(2, (await reopened.SideMatches.SingleAsync()).CreditedRound);
    }

    [Fact]
    public async Task NoCreditForInstantSurrenderSpectatorsOrAnUntrustedWriter()
    {
        var room = Start();
        room.Join(new Player { Id = 83, DisplayName = "Flocke" }, "viewer", Now);
        room.Surrender(Friend.Id, Now);
        var save = room.Capture(Now);
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        db.Players.AddRange(Host, Friend, new Player { Id = 83 });
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<AccessDeniedException>(() => SideMatchLogic.SaveAsync(db, new Actor(81, "Mila", false), save));
        Assert.Null(await SideMatchLogic.SaveAsync(db, Actor.System, save));
        Assert.All(await db.Players.ToListAsync(), p => Assert.Equal(0, p.GamesPlayed + p.Xp));
        Assert.Equal(0, (await db.SideMatches.SingleAsync()).CreditedRound);
    }

    [Fact]
    public void FirstBroadcastAfterRecoveryCarriesTheWholeTerrain()
    {
        var original = Start();
        Hit(original);
        var room = new SideRoom(original.Capture(Now), Now);
        room.Join(Host, "left", Now);
        room.Join(Friend, "right", Now);
        var frame = Assert.IsType<SideFrameDto>(Assert.Single(room.Drain(), m => m.Method == "Frame").Payload);
        Assert.Equal(0, frame.State.FromCut);
        Assert.NotEmpty(frame.State.Cuts);
        Assert.Equal(room.Snapshot(true).Frame!.State.Cuts, frame.State.Cuts);
    }

    [Fact]
    public void RestartWaitsForPlayersAndHostCanSubstituteOnlyAfterGrace()
    {
        var room = new SideRoom(Start().Capture(Now), Now);
        room.Join(Friend, "here", Now);
        Assert.Throws<HubException>(() => room.Resume(Friend.Id, Now));
        room.Input(Host.Id, 1, "charge", 0, 0, null, Now);
        room.Tick(Now.AddSeconds(61));
        Assert.Equal(Friend.Id, room.HostId);
        Assert.False(room.Snapshot(true).Frame!.State.Charging);
        room.Resume(Friend.Id, Now.AddSeconds(62));
        var after = room.Snapshot(true);
        Assert.False(after.Paused);
        Assert.True(after.Teams[0].Bot && after.Teams[0].Substitute);
        Assert.Null(after.Teams[0].PlayerId);
        room.Join(Host, "late", Now.AddMinutes(2));
        Assert.Equal(1, room.Snapshot().Spectators);
        Assert.False(room.Mine(Host.Id));
        Assert.Throws<HubException>(() => room.Surrender(Host.Id, Now.AddMinutes(2)));
    }

    [Fact]
    public async Task TiedAccountsHaveTheSamePositionInTheProfileAndLeaderboard()
    {
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        db.Players.AddRange(Host, Friend, new Player { Id = 91, DisplayName = "Mila" }, new Player { Id = 92, DisplayName = "Anna" });
        await db.SaveChangesAsync();
        var actor = new Actor(91, "Mila", false);
        var board = await PlayerLogic.LeaderboardAsync(db, actor, new ListRequest(null, new Dictionary<string, string?>(), "rank", false, 1));
        var stats = await PlayerLogic.StatsAsync(db, actor);
        Assert.Equal(3, stats.Rank);
        Assert.Equal(stats.Rank, board.Items.Single(p => p.PlayerId == actor.PlayerId).Rank);
    }

    [Fact]
    public void RepeatedRestartsCannotExtendAnUnclaimedSaveForever()
    {
        var save = Start().Capture(Now);
        var restored = new SideRoom(save, Now.AddHours(18));
        var second = restored.Capture(Now.AddHours(20));
        Assert.Equal(save.ExpiresAt, second.ExpiresAt);
        restored.Tick(Now.AddDays(1));
        Assert.True(restored.Closed);
        Assert.Throws<InvalidDataException>(() => new SideRoom(second, Now.AddDays(1)));
    }
}
