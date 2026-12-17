using BunnyWarfare.Business;
using BunnyWarfare.Data;
using BunnyWarfare.Game;
using Microsoft.EntityFrameworkCore;

namespace BunnyWarfare.Tests;

public sealed class ArenaTests
{
    private static World Seeded(WorldTheme theme) => SeedContent.AllWorlds().Single(w => w.Theme == theme);

    private static Terrain Map(WorldTheme theme)
    {
        var w = Seeded(theme);
        return Terrain.Generate(w.GridSize, w.Seed, w.HillHeight, w.Roughness, w.WaterLevel, theme);
    }

    [Fact]
    public async Task ServerUpgrade_AddsEachNewWorldOnlyOnce_AndPreservesCustomisations()
    {
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        db.Worlds.AddRange(SeedContent.AllWorlds().Take(12));
        await db.ActingAs(Actor.System.AuditId).SaveChangesAsync();
        await SeedLogic.EnsureAsync(db, Actor.System);
        var city = await db.Worlds.SingleAsync(w => w.Theme == WorldTheme.City);
        city.Name = "Meine Dächer";
        city.IsEnabled = false;
        await db.ActingAs(Actor.System.AuditId).SaveChangesAsync();
        await SeedLogic.EnsureAsync(db, Actor.System);
        Assert.Equal(SeedContent.AllWorlds().Count, await db.Worlds.CountAsync());
        Assert.False((await db.Worlds.SingleAsync(w => w.Name == "Meine Dächer")).IsEnabled);
        Assert.Single(await db.Worlds.Where(w => w.Theme == WorldTheme.Foundry).ToListAsync());
        Assert.Single(await db.Worlds.Where(w => w.Theme == WorldTheme.Canyon).ToListAsync());
        Assert.Single(await db.Worlds.Where(w => w.Theme == WorldTheme.Castle).ToListAsync());
        Assert.Single(await db.Worlds.Where(w => w.Theme == WorldTheme.Station).ToListAsync());
        Assert.Single(await db.Worlds.Where(w => w.Theme == WorldTheme.Fleet).ToListAsync());
    }

    [Theory]
    [InlineData(WorldTheme.City)]
    [InlineData(WorldTheme.Foundry)]
    [InlineData(WorldTheme.Canyon)]
    [InlineData(WorldTheme.Castle)]
    [InlineData(WorldTheme.Station)]
    [InlineData(WorldTheme.Fleet)]
    public void SameSettings_SameArena_WithVisibleGapsAndDestructibleCover(WorldTheme theme)
    {
        foreach (var size in new[] { GameRules.MinGridSize, Seeded(theme).GridSize, GameRules.MaxGridSize })
        {
            var terrain = Terrain.Generate(size, 42, 8, 0.5, 1, theme);
            Assert.Equal(terrain.Heights, Terrain.Generate(size, 42, 8, 0.5, 1, theme).Heights);
            Assert.NotEqual(terrain.Heights, Terrain.Generate(size, 43, 8, 0.5, 1, theme).Heights);
            var center = terrain.HeightAt(terrain.Width / 2, terrain.Width / 2);
            Assert.Equal(theme is WorldTheme.Castle or WorldTheme.Station, center > terrain.WaterLevel);
            Assert.True(terrain.HeightAt(0, 0) < terrain.WaterLevel);
            Assert.InRange(terrain.Heights.Count(h => h > terrain.WaterLevel + 0.4) / (double)terrain.Heights.Length, 0.35, 0.9);
            var highest = terrain.Heights.Max();
            var peak = Array.IndexOf(terrain.Heights, highest);
            terrain.Crater(new V3(peak % size * Terrain.CellSize, highest, peak / size * Terrain.CellSize), 2.5);
            Assert.Equal(highest - 2.5f, terrain.Heights[peak], 4);
        }
    }

    // Sample the same 20 cm walk that the game uses. The slope limit applies in
    // both directions so an accidental one-way drop cannot pass as a bridge.
    private static void Walk(Terrain terrain, double fromX, double fromZ, double toX, double toZ)
    {
        var dx = (toX - fromX) * terrain.Width;
        var dz = (toZ - fromZ) * terrain.Width;
        var length = Math.Sqrt(dx * dx + dz * dz);
        var steps = (int)Math.Ceiling(length / 0.2);
        var last = terrain.HeightAt(fromX * terrain.Width, fromZ * terrain.Width);
        for (var i = 1; i <= steps; i++)
        {
            var x = fromX * terrain.Width + dx * i / steps;
            var z = fromZ * terrain.Width + dz * i / steps;
            var h = terrain.HeightAt(x, z);
            Assert.True(h > terrain.WaterLevel + 0.05 && Math.Abs(h - last) <= Math.Max(0.3, 1.6 * length / steps),
                $"Blocked path at ({x:0.00}, {z:0.00}), {last:0.00} to {h:0.00}");
            last = h;
        }
    }

    [Fact]
    public void AllCityRoofs_ConnectAroundAnOpenIntersection()
    {
        var t = Map(WorldTheme.City);
        foreach (var row in new[] { 0.125, 0.375, 0.625, 0.875 })
        {
            Walk(t, 0.125, row, 0.375, row);
            Walk(t, 0.625, row, 0.875, row);
            Walk(t, row, 0.125, row, 0.375);
            Walk(t, row, 0.625, row, 0.875);
        }

        foreach (var outer in new[] { 0.125, 0.875 })
        {
            Walk(t, 0.375, outer, 0.625, outer);
            Walk(t, outer, 0.375, outer, 0.625);
        }

        Assert.True(t.HeightAt(t.Width * 0.375, t.Width / 2) < t.WaterLevel);
    }

    [Fact]
    public void EightRamps_ConnectTheFoundryRings()
    {
        var t = Map(WorldTheme.Foundry);
        for (var dx = -1; dx <= 1; dx++)
        {
            for (var dz = -1; dz <= 1; dz++)
            {
                if (dx != 0 || dz != 0)
                {
                    Walk(t, 0.5 + 0.11 * dx, 0.5 + 0.11 * dz, 0.5 + 0.35 * dx, 0.5 + 0.35 * dz);
                }
            }
        }

        Assert.True(t.HeightAt(t.Width * 0.75, t.Width * 0.60) < t.WaterLevel);
    }

    [Fact]
    public void TheCanyon_HasTwoWalkableCrossingsFromRimToRim()
    {
        var t = Map(WorldTheme.Canyon);
        Walk(t, 0.05, 0.25, 0.95, 0.25);
        Walk(t, 0.05, 0.75, 0.95, 0.75);
        Assert.True(t.HeightAt(t.Width * 0.15, t.Width * 0.25) > t.HeightAt(t.Width * 0.55, t.Width * 0.25) + 4);
    }

    [Fact]
    public void TheCastle_ConnectsTheCourtyardToTheWallsAndAllFourTowers()
    {
        var t = Map(WorldTheme.Castle);
        Walk(t, 0.17, 0.5, 0.83, 0.5);
        Walk(t, 0.5, 0.17, 0.5, 0.83);
        foreach (var wall in new[] { 0.17, 0.83 })
        {
            Walk(t, 0.17, wall, 0.83, wall);
            Walk(t, wall, 0.17, wall, 0.83);
        }

        var tower = t.HeightAt(t.Width * 0.17, t.Width * 0.17);
        var battlement = t.HeightAt(t.Width * 0.5, t.Width * 0.17);
        Assert.True(tower > battlement && battlement > t.HeightAt(t.Width * 0.5, t.Width * 0.5));
        Assert.True(t.HeightAt(t.Width * 0.5, t.Width * 0.08) < t.WaterLevel);
    }

    [Fact]
    public void Nova_HasSixAccessiblePodsAndTwoOuterCorridorsInLowGravity()
    {
        var world = Seeded(WorldTheme.Station);
        Assert.Equal(0, world.MaxWind);
        Assert.Equal(5, world.Gravity);
        var t = Map(WorldTheme.Station);
        for (var i = 0; i < 6; i++)
        {
            var angle = i * Math.Tau / 6;
            Walk(t, 0.5, 0.5, 0.5 + 0.33 * Math.Cos(angle), 0.5 + 0.33 * Math.Sin(angle));
        }

        foreach (var z in new[] { 0.5 - 0.33 * Math.Sqrt(3) / 2, 0.5 + 0.33 * Math.Sqrt(3) / 2 })
        {
            Walk(t, 0.335, z, 0.665, z);
        }

        Assert.True(t.HeightAt(t.Width * 0.5, t.Width * 0.28) < t.WaterLevel);
    }

    [Fact]
    public void BothShips_HaveMastsWalkableSternsAndBreakableBoardingPlanks()
    {
        var t = Map(WorldTheme.Fleet);
        foreach (var x in new[] { 0.215, 0.785 })
        {
            Walk(t, x, 0.17, x, 0.83);
            var stern = x < 0.5 ? 0.83 : 0.17;
            Assert.True(t.HeightAt(x * t.Width, stern * t.Width) > t.HeightAt(x * t.Width, 0.5 * t.Width));
        }

        Assert.True(t.OnMast(0.27 * t.Width, 0.5 * t.Width));
        Assert.True(t.OnMast(0.73 * t.Width, 0.17 * t.Width));
        Assert.True(t.HeightAt(0.27 * t.Width, 0.5 * t.Width) > t.HeightAt(0.22 * t.Width, 0.5 * t.Width) + 1);
        foreach (var z in new[] { 0.35, 0.65 })
        {
            Walk(t, 0.27, z, 0.73, z);
            var x = t.Width / 2;
            var y = t.HeightAt(x, z * t.Width);
            t.Crater(new V3(x, y, z * t.Width), 3.5);
            Assert.True(t.HeightAt(x, z * t.Width) < t.WaterLevel);
        }
    }

    [Theory]
    [InlineData(WorldTheme.City, false)]
    [InlineData(WorldTheme.Foundry, false)]
    [InlineData(WorldTheme.Canyon, false)]
    [InlineData(WorldTheme.Castle, false)]
    [InlineData(WorldTheme.Station, false)]
    [InlineData(WorldTheme.Fleet, false)]
    [InlineData(WorldTheme.City, true)]
    [InlineData(WorldTheme.Foundry, true)]
    [InlineData(WorldTheme.Canyon, true)]
    [InlineData(WorldTheme.Castle, true)]
    [InlineData(WorldTheme.Station, true)]
    [InlineData(WorldTheme.Fleet, true)]
    public void FullLobby_StartsWithSafeFooting_AndBotsCanFire(WorldTheme theme, bool smallestCustomMap)
    {
        var world = Seeded(theme);
        if (smallestCustomMap)
        {
            world.GridSize = GameRules.MinGridSize;
            world.HillHeight = 1;
            world.Roughness = 1;
            world.Seed = 0;
        }

        var match = new Match { Id = 51, Name = "Test", HostPlayerId = 1, WorldId = world.Id, MaxTeams = 8, BunniesPerTeam = 6, BunnyHealth = 100, TurnSeconds = 30 };
        var room = new MatchRoom(match, world);
        room.SeatPlayer(new Player { Id = 1, DisplayName = "Host", TeamName = "Hosts", TeamColor = "#c2410c" });
        for (var i = 1; i < match.MaxTeams; i++)
        {
            room.AddBot(1, BotLevel.Normal);
        }

        room.StartGame(SeedContent.AllWeapons(), DateTime.UnixEpoch);
        var game = room.Game!;
        Assert.Equal(48, game.Bunnies.Count);
        Assert.All(game.Bunnies, b =>
        {
            var p = b.Position;
            Assert.True(game.Terrain.HasFooting(p.X, p.Y, p.Z));
            Assert.True(p.Y > game.Terrain.WaterLevel + 0.4);
            Assert.False(theme == WorldTheme.Fleet && game.Terrain.OnMast(p.X, p.Z));
            Assert.DoesNotContain(game.Bunnies, other => other != b && p.DistanceTo(other.Position) < 2 * Simulation.BunnyRadius);
        });
        var team = game.Teams.First(t => t.IsBot);
        var shooter = game.Bunnies.First(b => b.TeamIndex == team.Index);
        var decision = Bot.Plan(game, team, shooter);
        Assert.NotNull(decision);
        var shot = Simulation.Fire(game, shooter, decision.Weapon, decision.Aim);
        Assert.True(shot.Projectiles.Count + shot.Rays.Count > 0);

        // A 23.5 m custom map can be too crowded for a crate's 2.5 m exclusion
        // zone. Drops are deferred until some of the teams have been eliminated.
        if (smallestCustomMap)
        {
            foreach (var bunny in game.Bunnies.Where(b => b.TeamIndex > 1))
            {
                bunny.Health = 0;
            }
        }

        var spot = Crates.FindSpot(game);
        Assert.NotNull(spot);
        Assert.True(spot.Value.Y >= game.Terrain.WaterLevel + 0.3);
        Assert.False(theme == WorldTheme.Fleet && game.Terrain.OnMast(spot.Value.X, spot.Value.Z));
    }
}
