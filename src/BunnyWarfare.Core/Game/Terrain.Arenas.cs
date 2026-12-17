using BunnyWarfare.Data;

namespace BunnyWarfare.Game;

public sealed partial class Terrain
{
    // Work in fractions of the map so the layout is recognisable at any admin grid size.
    // Walkways are ordinary height samples. A shot can cut a route, and the same crater
    // that the server uses for movement and projectiles also opens the gap in the browser.
    private static Terrain GenerateArena(int size, int seed, double height, double rough, double level, WorldTheme theme)
    {
        var heights = new float[size * size];
        var width = (size - 1) * CellSize;
        var surface = theme switch
        {
            WorldTheme.City => Rooftops(seed, width, height, rough),
            WorldTheme.Foundry => Steelworks(seed, width, height, rough),
            WorldTheme.Canyon => Gorge(seed, width, height, rough),
            _ => throw new ArgumentOutOfRangeException(nameof(theme)),
        };
        for (var z = 0; z < size; z++)
        {
            for (var x = 0; x < size; x++)
            {
                var h = surface(x / (size - 1.0), z / (size - 1.0));
                heights[z * size + x] = (float)(level + h);
            }
        }

        return new Terrain(size, heights, level);
    }

    private const double BelowDeck = -3;
    // At the minimum editor height (1 m), retain spawn clearance above the
    // lethal plane. Canyon terrain additionally varies by up to 0.35 m.
    private const double DeckClearance = 0.6;
    private const double GorgeClearance = 0.8;

    internal bool HasFooting(double x, double y, double z)
    {
        const double step = 0.75;
        bool Safe(double px, double pz)
        {
            var ground = HeightAt(px, pz);
            return ground > WaterLevel + 0.1 && Math.Abs(ground - y) < step;
        }

        return Safe(x - step, z) && Safe(x + step, z) && Safe(x, z - step) && Safe(x, z + step);
    }

    private static Func<double, double, double> Rooftops(int seed, double width, double height, double rough)
    {
        const double halfRoof = 0.09, halfWalk = 0.025;
        // Rotationally paired roofs, different elevation on each block. Limit the
        // difference to the length of a ramp even on the smallest custom maps.
        var relief = Math.Min(width * 0.07, Math.Min(height - DeckClearance, height * (0.25 + 0.4 * rough)));
        var roofs = new double[4, 4];
        for (var row = 0; row < 2; row++)
        {
            for (var col = 0; col < 4; col++)
            {
                roofs[col, row] = roofs[3 - col, 3 - row] = height - relief * Lattice(seed, col, row);
            }
        }

        // Each group of four roofs is connected. Only the outermost walkways
        // cross the two main avenues, leaving the central intersection open.
        double Walk(double across, int row, bool alongX)
        {
            var road = (int)Math.Round(across * 4);
            if (road is 0 or 4 || (road == 2 && row is 1 or 2))
            {
                return BelowDeck;
            }

            var left = alongX ? roofs[road - 1, row] : roofs[row, road - 1];
            var right = alongX ? roofs[road, row] : roofs[row, road];
            return double.Lerp(left, right, 0.5 + (across - road * 0.25) / (0.25 - 2 * halfRoof));
        }

        return (x, z) =>
        {
            var col = Math.Min(3, (int)(4 * x));
            var row = Math.Min(3, (int)(4 * z));
            var dx = x - (col + 0.5) * 0.25;
            var dz = z - (row + 0.5) * 0.25;
            if (Math.Abs(dx) <= halfRoof && Math.Abs(dz) <= halfRoof)
            {
                // Elevator housings provide solid, destructible cover off the main path.
                var cornerX = (row % 2 == 0 ? 1 : -1) * 0.051;
                var cornerZ = (col % 2 == 0 ? 1 : -1) * 0.051;
                var raised = Math.Abs(dx - cornerX) < 0.024 && Math.Abs(dz - cornerZ) < 0.02;
                return roofs[col, row] + (raised ? 1.6 : 0);
            }

            if (Math.Abs(dz) <= halfWalk)
            {
                return Walk(x, row, true);
            }

            return Math.Abs(dx) <= halfWalk ? Walk(z, col, false) : BelowDeck;
        };
    }

    private static Func<double, double, double> Steelworks(int seed, double width, double height, double rough)
    {
        var rise = Math.Min(width * 0.07, Math.Min(height - DeckClearance, height * (0.22 + 0.4 * rough)));
        var low = height - rise;
        var offset = 0.17 + Lattice(seed, 0, 0) * 0.04;
        var stackHeight = 1.5 + 0.6 * Lattice(seed, 1, 0);
        return (x, z) =>
        {
            var dx = Math.Abs(x - 0.5);
            var dz = Math.Abs(z - 0.5);
            var outer = Math.Max(dx, dz);
            var inner = Math.Min(dx, dz);
            var octagon = Math.Max(outer, (dx + dz) / Math.Sqrt(2));
            if (outer > 0.43 || octagon < 0.082)
            {
                return BelowDeck;
            }

            if (outer >= 0.29)
            {
                // The square outer gallery has stacks of steel for cover.
                var stack = Math.Abs(inner - offset) < 0.047 && Math.Abs(outer - 0.375) < 0.029;
                return low + (stack ? stackHeight : 0);
            }

            if (octagon <= 0.21)
            {
                return height;
            }

            // Four straight and four diagonal ramps lead to the hot central ring.
            if (inner > 0.028 && outer - inner > 0.039)
            {
                return BelowDeck;
            }

            return double.Lerp(height, low, (octagon - 0.21) / (octagon - 0.21 + 0.29 - outer));
        };
    }

    private static Func<double, double, double> Gorge(int seed, double width, double height, double rough)
    {
        // The small plateaus have the same routes as the tall ones. Only the
        // walkable rise is capped so the ramps between terraces remain passable.
        var relief = Math.Min(width * 0.13, Math.Min(height - GorgeClearance, height * 0.78));
        return (x, z) =>
        {
            var bend = 0.058 * Math.Sin(Math.Tau * z);
            var across = Math.Abs(x - 0.5 - bend);
            var noise = Fbm(seed, x * 7, z * 7, 3, 0.5) - 0.5;
            var bank = across + 0.045 * rough * noise;
            if (Math.Min(Math.Min(x, 1 - x), Math.Min(z, 1 - z)) < 0.032 + 0.038 * rough * noise)
            {
                return BelowDeck;
            }

            if (across < 0.06 && Math.Abs(Math.Abs(z - 0.5) - 0.25) > 0.029)
            {
                return BelowDeck;
            }

            var steps = SmoothStep(0.115, 0.181, bank) + SmoothStep(0.235, 0.301, bank) + SmoothStep(0.355, 0.421, bank);
            var ground = height - relief + steps * relief / 3 + noise * rough * 0.7;
            // Paired rock towers leave flanking routes along the rim and the gorge floor.
            var towerX = (x < 0.5 ? 1 - x : x) - 0.71;
            var towerZ = (x < 0.5 ? 1 - z : z) - 0.35;
            var radius = Math.Sqrt(towerX * towerX + towerZ * towerZ) + noise * rough * 0.03;
            return ground + 4.2 * SmoothStep(0.051, 0.032, radius);
        };
    }
}
