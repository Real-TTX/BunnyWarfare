using BunnyWarfare.Data;
using BunnyWarfare.Game;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore;

namespace BunnyWarfare.Tests;

public sealed class SideRoomTests
{
    private static readonly Player Host = new() { Id = 41, DisplayName = "Flocke", Fur = "brown" };
    private static readonly Player Guest = new() { Id = 42, DisplayName = "Hoppel", IsGuest = true };
    private static readonly Player Viewer = new() { Id = 43, DisplayName = "Zuschauer" };
    private static readonly DateTime Now = new(2026, 12, 17, 12, 0, 0, DateTimeKind.Utc);

    private static SideRoom Lobby() => new(Host, "a", "meadow", 2, 1, 45, true, Now);

    private static SideRoom Duel()
    {
        var room = Lobby();
        room.Join(Guest, "b", Now);
        room.Start(Host.Id, false, Now);
        return room;
    }

    private static SideFrameDto Frame(SideRoom room) => Assert.IsType<SideFrameDto>(room.Snapshot(true).Frame);

    [Theory]
    [InlineData("unknown", 2, 1, 45)]
    [InlineData("dusk", 5, 1, 45)]
    [InlineData("meadow", 2, 3, 45)]
    [InlineData("frost", 2, 1, 0)]
    public void InvalidGamesAreRejected(string map, int count, int size, int seconds)
    {
        Assert.Throws<HubException>(() => new SideRoom(Host, "a", map, count, size, seconds, true, Now));
    }

    [Fact]
    public void OnlyTheHostCanChangeTheLobbyAndTeamsHaveContiguousIndices()
    {
        var room = Lobby();
        Assert.Throws<HubException>(() => room.Start(Host.Id, false, Now));
        room.Join(Guest, "b", Now);
        room.Join(Guest, "b2", Now);
        Assert.Throws<HubException>(() => room.AddBot(Guest.Id, Now));
        Assert.Throws<HubException>(() => room.AddBot(Host.Id, Now));
        Assert.Throws<HubException>(() => room.Start(Guest.Id, false, Now));
        Assert.Throws<HubException>(() => room.RemoveTeam(Guest.Id, 0, Now));
        Assert.Throws<HubException>(() => room.RemoveTeam(Host.Id, 0, Now));
        room.RemoveTeam(Host.Id, 1, Now);
        Assert.False(room.Contains("b"));
        Assert.False(room.Contains("b2"));
        Assert.Equal(2, Assert.Single(room.Drain(), m => m.Method == "Closed").Targets.Length);
        room.AddBot(Host.Id, Now);
        var teams = room.Snapshot().Teams;
        Assert.Equal([0, 1], teams.Select(t => t.Index));
        Assert.Equal(Host.Fur, teams[0].Fur);
        Assert.NotEqual(teams[0].Color, teams[1].Color);
        Assert.True(teams[1].Bot);
        room.Start(Host.Id, false, Now);
        Assert.Throws<HubException>(() => room.RemoveTeam(Host.Id, 1, Now));
    }

    [Fact]
    public void StaleActionsSpectatorsAndNonFiniteInputsCannotControlTheGame()
    {
        var room = Duel();
        room.Join(Viewer, "c", Now);
        Assert.Equal(1, room.Snapshot().Spectators);
        var turn = Frame(room).State.Turn;
        Assert.Throws<HubException>(() => room.Input(Guest.Id, turn, "charge", 0, 0, null, Now));
        Assert.Throws<HubException>(() => room.Input(Viewer.Id, turn, "charge", 0, 0, null, Now));
        Assert.Throws<HubException>(() => room.Surrender(Viewer.Id, Now));
        Assert.Throws<HubException>(() => room.Input(Host.Id, turn, "select", 0, 0, "fake", Now));
        Assert.Throws<HubException>(() => room.Input(Host.Id, turn, "aim", double.NaN, 0, null, Now));
        room.Input(Host.Id, turn - 1, "charge", 0, 0, null, Now);
        Assert.False(Frame(room).State.Charging);
        room.Input(Host.Id, turn, "charge", 0, 0, null, Now);
        Assert.True(Frame(room).State.Charging);
        room.Leave("a", true, Now);
        Assert.False(Frame(room).State.Charging);
        room.Join(Host, "reload", Now.AddSeconds(5));
        Assert.True(room.Snapshot().Teams[0].Connected);
        Assert.Equal(Host.Id, room.HostId);
    }

    [Fact]
    public void OnlyLiveFramesDrainEventsAndTerrainEdits()
    {
        var room = Duel();
        var original = Frame(room);
        var first = Assert.IsType<SideFrameDto>(Assert.Single(room.Drain(), m => m.Method == "Frame").Payload);
        Assert.Contains(first.Events, e => e.Type == "turn");
        Assert.Empty(original.Events);
        var turn = original.State.Turn;
        room.Input(Host.Id, turn, "aim", 162, 550, null, Now);
        room.Input(Host.Id, turn, "charge", 0, 0, null, Now);
        room.Input(Host.Id, turn, "release", 0, 0, null, Now);
        var received = 0;
        var last = first.Seq;
        for (var i = 1; i <= 30; i++)
        {
            room.Tick(Now.AddMilliseconds(50 * i));
            var frame = Assert.IsType<SideFrameDto>(Assert.Single(room.Drain(), m => m.Method == "Frame").Payload);
            Assert.True(frame.Seq > last);
            Assert.Equal(received, frame.State.FromCut);
            received += frame.State.Cuts.Length;
            last = frame.Seq;
            var sync = Frame(room);
            Assert.Equal(received, sync.State.Cuts.Length);
            Assert.Equal(0, sync.State.FromCut);
        }
        Assert.True(received > 0);
        Assert.Empty(original.State.Cuts);
        Assert.Null(room.Snapshot().Frame);
    }

    [Fact]
    public void ASlowConnectionDoesNotStopTheClockOrLoseChanges()
    {
        var room = Duel();
        room.Drain();
        room.Input(Host.Id, 1, "jump", 0, 0, null, Now);
        room.Tick(Now.AddMilliseconds(50), publish: false);
        room.Tick(Now.AddMilliseconds(100), publish: false);
        Assert.Empty(room.Drain());
        room.Tick(Now.AddMilliseconds(150));
        var frame = Assert.IsType<SideFrameDto>(Assert.Single(room.Drain()).Payload);
        Assert.Contains(frame.Events, e => e.Type == "jump");
        Assert.InRange(frame.State.Remaining, 44.84, 44.86);
    }

    [Fact]
    public void DisconnectKeepsASeatUntilGraceExpiresAndMigratesHost()
    {
        var room = Duel();
        room.Leave("a", true, Now);
        room.Tick(Now.AddSeconds(59));
        Assert.Equal(Host.Id, room.HostId);
        room.Tick(Now + SideRoom.Grace);
        Assert.Equal(Guest.Id, room.HostId);
        Assert.Equal("over", room.Status);
        Assert.Equal(1, room.Snapshot().Teams[1].Wins);
        room.Start(Guest.Id, true, Now.AddSeconds(70));
        Assert.True(room.Snapshot().Teams[0].Bot);
        Assert.Equal(2, Frame(room).Round);
        Assert.Equal(1, room.Snapshot().Teams[1].Wins);
    }

    [Fact]
    public void ExplicitSurrenderKeepsTheTeamForRematchesAndAwardsOnlyOneWin()
    {
        var room = Duel();
        room.Surrender(Guest.Id, Now);
        room.Tick(Now.AddMilliseconds(50));
        var last = Frame(room);
        room.Tick(Now.AddSeconds(2));
        Assert.True(room.Snapshot().Teams[1].Surrendered);
        Assert.Equal("over", room.Status);
        Assert.Throws<HubException>(() => room.Start(Guest.Id, true, Now.AddSeconds(3)));
        room.Start(Host.Id, true, Now.AddSeconds(3));
        Assert.False(room.Snapshot().Teams[1].Surrendered);
        Assert.False(room.Snapshot().Teams[1].Bot);
        Assert.Equal(1, room.Snapshot().Teams[0].Wins);
        Assert.True(Frame(room).Seq > last.Seq);
    }

    [Fact]
    public void ChatIsBoundedAndDoesNotIncludeGameState()
    {
        var room = Duel();
        room.Drain();
        room.Chat(Guest, "  Bravo!  ");
        var chat = Assert.IsType<SideChatDto>(Assert.Single(room.Drain()).Payload);
        Assert.Equal("Bravo!", chat.Text);
        Assert.Equal(Guest.DisplayName, chat.Name);
        Assert.Throws<HubException>(() => room.Chat(Guest, new string('a', 241)));
    }

    [Fact]
    public async Task PrivateInvitesAndPublicGamesAreIsolatedAndRoomsExpireWithoutHumanPlayers()
    {
        var services = new ServiceCollection().AddLogging();
        services.AddSignalR();
        var name = Guid.NewGuid().ToString();
        services.AddDbContext<AppDbContext>(o => o.UseInMemoryDatabase(name));
        services.AddSingleton<SideRooms>();
        await using var container = services.BuildServiceProvider();
        var rooms = container.GetRequiredService<SideRooms>();
        var hidden = await rooms.CreateAsync(Host, "a", "dusk", 2, 2, 30, false);
        var visible = await rooms.CreateAsync(Guest, "b", "frost", 4, 1, 60, true);
        Assert.Equal(visible.Token, Assert.Single(rooms.ListRooms()).Token);
        await Assert.ThrowsAsync<HubException>(() => rooms.JoinAsync(Host, "a", visible.Token));
        await Assert.ThrowsAsync<HubException>(() => rooms.JoinAsync(Viewer, "c", "bogus"));
        await rooms.Apply("a", r => r.AddBot(Host.Id, DateTime.UtcNow));
        await rooms.Apply("a", r => r.Start(Host.Id, false, DateTime.UtcNow));
        var watching = await rooms.JoinAsync(Viewer, "c", hidden.Token);
        Assert.NotNull(watching.Frame);
        Assert.Equal(1, watching.Spectators);
        Assert.Equal(1, rooms.Stats().Running);
        Assert.Equal(3, rooms.Stats().Players.Length);
        await rooms.LeaveAsync("a", true);
        rooms.Tick(DateTime.UtcNow.AddSeconds(61));
        Assert.Throws<HubException>(() => rooms.Sync("c"));
        Assert.Equal(0, rooms.Stats().Running);
        await rooms.LeaveAsync("b", false);
        Assert.Empty(rooms.ListRooms());
        await rooms.CheckpointAsync(CancellationToken.None);
    }
}
