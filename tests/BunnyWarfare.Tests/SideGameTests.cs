using System.Security.Cryptography;
using BunnyWarfare.Game;

namespace BunnyWarfare.Tests;

public sealed class SideGameTests
{
    // Fixtures generated with Node using makeLand(id).mask and SideGame in wwwroot/js/game/side/.
    // Land is never uploaded to a room. Both runtimes must start from exactly the same pixels.
    [Theory]
    [InlineData("meadow", "5e30ad81e88a21c204826947e5c6fa42c8024ddfb5ac31eeae634f874e916ed1")]
    [InlineData("dusk", "74a0a4ce67a14e15005959655035390f2e403ab07617dd18813b7872ece17537")]
    [InlineData("frost", "6bf3d778856676f6f3149dda86c8d6b15ef975a9a143f9bb9fdf875e21888a31")]
    public void StartingTerrainMatchesBrowser(string map, string sha256)
    {
        var terrain = new SideTerrain(map);
        var mask = new byte[SideTerrain.Width * SideTerrain.Height];
        for (var y = 0; y < SideTerrain.Height; y++)
            for (var x = 0; x < SideTerrain.Width; x++)
                if (terrain.Solid(x, y)) mask[y * SideTerrain.Width + x] = 1;
        Assert.Equal(sha256, Convert.ToHexStringLower(SHA256.HashData(mask)));
    }

    [Theory]
    [InlineData("meadow", "carrot", 754.1688873, 375.1608731, 1, 200, 200)]
    [InlineData("meadow", "beet", 698.2145594, 376.0118112, 1, 200, 200)]
    [InlineData("meadow", "cabbage", 754.1688873, 375.1608731, 6, 189, 181)]
    [InlineData("meadow", "drill", 829.3646505, 421.5114392, 11, 200, 196)]
    [InlineData("dusk", "beet", 952.7647045, 519.0371386, 1, 200, 147)]
    [InlineData("frost", "carrot", 509.4007669, 359.0664582, 1, 100, 200)]
    public void ShotsAgreeWithLocalSimulation(string map, string kind, double x, double y, int cuts, int hp0, int hp1)
    {
        var game = new SideGame(map, [false, false], 2, 45, 1);
        game.Input("select", weapon: kind);
        game.Input("charge");
        game.Update(1);
        game.Input("release");
        Assert.Single(game.Snapshot(0).Shots);
        game.Update(8);
        var events = game.DrainEvents();
        var blast = events.First(e => e.Type == "blast");
        Assert.Equal(kind, blast.Kind);
        Assert.Equal(x, blast.X, 5);
        Assert.Equal(y, blast.Y, 5);
        Assert.Empty(game.DrainEvents());
        var result = game.Snapshot(0);
        Assert.Equal(2, result.Turn);
        Assert.Equal(cuts, result.CutCount);
        Assert.Equal(hp0, result.Bunnies.Where(b => b.Team == 0).Sum(b => b.Hp));
        Assert.Equal(hp1, result.Bunnies.Where(b => b.Team == 1).Sum(b => b.Hp));
    }

    [Theory]
    [InlineData("meadow", 2, 4, 1, 4)]
    [InlineData("dusk", 3, 14, 0, 19)]
    [InlineData("frost", 4, 13, 0, 37)]
    public void BotsFinishLikeLocalBots(string map, int count, int turns, int winner, int cuts)
    {
        var game = new SideGame(map, Enumerable.Repeat(true, count).ToArray(), 2, 45, 31976);
        Assert.False(game.CanAct);
        game.Input("skip");
        game.Input("axes", 1, 1);
        game.Update(300);
        Assert.True(game.Over);
        Assert.Equal(turns, game.Turn);
        Assert.Equal(winner, game.Winner);
        Assert.Equal(cuts, game.CutCount);
        Assert.Single(game.DrainEvents(), e => e.Type == "over");
    }

    [Fact]
    public void DrillingDeltasResumeFromConfirmedCutAndLeavePreviousSnapshotsUnchanged()
    {
        var game = new SideGame("meadow", [false, false], 2, 45, 1);
        var initial = game.Snapshot(0);
        game.Input("select", weapon: "drill");
        game.Input("charge");
        game.Update(1);
        game.Input("release");
        game.Update(1.48);
        var first = game.Snapshot(0);
        Assert.NotEmpty(first.Cuts);
        game.Update(2);
        var delta = game.Snapshot(first.CutCount);
        Assert.NotEmpty(delta.Cuts);
        Assert.Equal(first.CutCount, delta.FromCut);
        var full = game.Snapshot(0);
        Assert.Equal(full.Cuts, first.Cuts.Concat(delta.Cuts));
        Assert.Empty(initial.Cuts);
        Assert.All(initial.Bunnies, b => Assert.Equal(100, b.Hp));
        Assert.Empty(game.Snapshot(game.CutCount).Cuts);
        Assert.Equal(0, game.Snapshot(game.CutCount + 1).FromCut);
        Assert.Equal(0, game.Snapshot(-1).FromCut);
    }

    [Fact]
    public void ChargeAndAxesClearOnTurnAndOnLossOfFocus()
    {
        var game = new SideGame("frost", [true, false, false], 1, 30, 2);
        Assert.Equal(1, game.ActiveTeam);
        game.Input("axes", 1, 1);
        game.Input("charge");
        game.Update(0.3);
        game.Input("clear");
        var state = game.Snapshot(0);
        game.Input("release");
        game.Update(0.3);
        Assert.False(state.Charging);
        Assert.Equal(0.6, state.Power);
        Assert.Equal(state.Angle, game.Snapshot(0).Angle);
        Assert.Equal(state.Bunnies, game.Snapshot(0).Bunnies);
        game.Input("axes", -1, -1);
        game.Input("skip");
        game.Update(1);
        var next = game.Snapshot(0);
        Assert.Equal(2, game.ActiveTeam);
        Assert.Equal(34, next.Angle);
        Assert.Equal(1, next.Stamina);
        Assert.Equal(520, next.Bunnies[2].X);
        game.Update(next.Remaining - 0.1);
        game.Input("charge");
        game.Update(1);
        Assert.Equal(0, game.ActiveTeam);
        Assert.DoesNotContain(game.DrainEvents(), e => e.Type == "launch");
    }

    [Fact]
    public void InvalidCommandsCannotAlterPhysicsOrSelectFragments()
    {
        var game = new SideGame("meadow", [false, true], 1, 45, 7);
        game.Input("aim", double.NaN, 25);
        game.Input("axes", double.PositiveInfinity, 0.25);
        game.Input("select", weapon: "leaf");
        game.Input("select", weapon: "unknown");
        game.Input("adjust", double.NegativeInfinity);
        game.Input("release");
        game.Update(double.NaN);
        game.Update(double.PositiveInfinity);
        game.Update(1);
        var state = game.Snapshot(0);
        Assert.Equal("carrot", state.Weapon);
        Assert.Equal(34, state.Angle);
        Assert.Equal(44, state.Remaining, 6);
        Assert.Equal(1, state.Stamina);
        Assert.True(game.CanAct);
        game.Input("axes", 5, 5);
        game.Input("jump");
        game.Update(0.5);
        var jumping = game.Snapshot(0);
        Assert.False(jumping.Bunnies[0].Grounded);
        Assert.Equal(128 + 109 / 2.0, jumping.Bunnies[0].X, 5);
        Assert.Equal(34 + 53 / 2.0, jumping.Angle, 5);
    }

    [Fact]
    public void SurrenderSkipsDeadTeamsAndCannotChangeTheWinnerAfterwards()
    {
        var game = new SideGame("meadow", [false, true, false], 2, 45, 1);
        game.Input("charge");
        game.Surrender(1);
        game.Surrender(1);
        game.Input("skip");
        game.Update(1);
        Assert.Equal(2, game.ActiveTeam);
        game.Surrender(2);
        game.Surrender(0);
        game.Update(5);
        Assert.True(game.Over);
        Assert.False(game.CanAct);
        Assert.Equal(0, game.Winner);
        Assert.Single(game.DrainEvents(), e => e.Type == "over");
    }
}
