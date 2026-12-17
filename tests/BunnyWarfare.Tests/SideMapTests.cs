using System.Security.Cryptography;
using BunnyWarfare.Game;

namespace BunnyWarfare.Tests;

public sealed class SideMapTests
{
    // Same fixtures as tests/maps.test.mjs. A full-size byte per pixel includes the empty space
    // under the hazard, even though the game stores only a packed BitArray above that line.
    private static string Digest(SideTerrain terrain)
    {
        var bytes = new byte[SideTerrain.Width * SideTerrain.Height];
        for (var y = 0; y < SideTerrain.Height; y++)
            for (var x = 0; x < SideTerrain.Width; x++)
                if (terrain.Solid(x, y)) bytes[y * SideTerrain.Width + x] = 1;
        return Convert.ToHexStringLower(SHA256.HashData(bytes));
    }

    [Theory]
    [InlineData("city", "a3890943f7f106eb74ac23118f15fa4c6f9670e9ed51ef8afc95c34331104f44",
        "8ff5a9f6e9b11641189ac454fd63c1895d44055d1aeb8ce4dcb5c272c235b90f")]
    [InlineData("mine", "1b2d1d4d424ec80573dd690c053b6f26fa5091463d59e2082bfaa003b00b5a27",
        "48630cba4d7d37086d8c95aea5ddfecc43bbd8a594d6b608bfdc2e4393b83fae")]
    [InlineData("factory", "378543bc2fb68fd5b2df6e3da0ea80c2d3e64c1fd2af127ca48ad1d6a5b13ba5",
        "a52abf51be9916401512fe81c6e325a6dd200315f7e3d9284b8a69c50f6ec14e")]
    [InlineData("castle", "ba5c85fb9507a61406fcb38f13106f13356a7767eb05af2ede3dd204d961e6da",
        "3b24704c132e81c30371c0e8c00f85f3cef70e9777c15deb9e730e3b7e13f2e9")]
    [InlineData("station", "34e3871c464271a8a4905c6be9090e59000fc1eeb09ec7e92221665c4cea8df5",
        "ffca244b9ae5188cbbb9df72d7f15f8cb389ec01e9d6e6f2ba1e57deaf62959d")]
    [InlineData("fleet", "a16556e940ae7e370f3d63296e4bd3fee475ac45836a83b49030ed2da22fc646",
        "eed7fd6bc57e53cdd29ff25100eeecc510b3d3d621de4a755fed98d2c35639f8")]
    public void FullMaskMatchesBrowserBeforeAndAfterDamage(string map, string intact, string blasted)
    {
        var terrain = new SideTerrain(map);
        Assert.Equal(intact, Digest(terrain));
        terrain.Carve(new SideCut(133.25, 403, 83));
        terrain.Carve(new SideCut(304, 439.75, 58));
        terrain.Carve(new SideCut(720, 423.5, 65));
        terrain.Carve(new SideCut(521, 515.125, 43));
        terrain.Carve(new SideCut(686.25, 635.75, 90));
        Assert.Equal(blasted, Digest(terrain));
        Assert.Equal(intact, Digest(new SideTerrain(map)));
    }

    [Theory]
    [InlineData("city", 25, 2)]
    [InlineData("mine", 25, 0)]
    [InlineData("factory", 16, 0)]
    [InlineData("castle", 22, 1)]
    [InlineData("station", 12, 1)]
    [InlineData("fleet", 18, 1)]
    public void FourTeamsStartSafelyAndFinishWithTheSameWinnerAsTheBrowser(string map, int turns, int winner)
    {
        var game = new SideGame(map, [true, true, true, true], 2, 45, 31976);
        var terrain = new SideTerrain(map);
        var initial = game.Snapshot(0);
        Assert.Equal(8, initial.Bunnies.Length);
        foreach (var b in initial.Bunnies)
        {
            Assert.True(terrain.Solid(b.X, b.Y));
            Assert.False(terrain.Solid(b.X, b.Y - 1));
            Assert.True(b.Y < SideTerrain.Water);
        }

        game.Update(360);
        Assert.True(game.Over);
        Assert.Equal(turns, game.Turn);
        Assert.Equal(winner, game.Winner);
    }
}
