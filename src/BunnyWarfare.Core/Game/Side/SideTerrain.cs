using System.Collections;

namespace BunnyWarfare.Game;

/// <summary>One bit per pixel. The browser builds the same starting silhouette in side/land.js.</summary>
internal sealed class SideTerrain
{
    internal const int Width = 1440;
    internal const int Height = 810;
    internal const int Water = 682;

    private sealed record Profile((int X, int Y)[] Coast, (int Left, int Right)[] Gaps, (int X, int Y, int Rx, int Ry)[] Arches);

    private static readonly Dictionary<string, BitArray> Maps = new()
    {
        ["meadow"] = Build(new Profile(
            [(25, 602), (43, 480), (80, 438), (154, 431), (220, 471), (272, 502), (341, 510), (373, 515), (386, 666),
                (439, 628), (454, 478), (490, 449), (551, 444), (619, 389), (659, 375), (720, 374)],
            [(0, 25), (386, 439)],
            [(720, 693, 131, 224), (174, 620, 73, 51), (369, 664, 52, 69)])),
        ["dusk"] = Build(new Profile(
            [(44, 576), (60, 386), (85, 357), (159, 358), (187, 389), (197, 657),
                (242, 594), (256, 452), (277, 440), (335, 439), (400, 408), (452, 466), (487, 517),
                (558, 519), (613, 477), (649, 461), (705, 460), (713, 535)],
            [(0, 44), (197, 242), (713, 721)],
            [(391, 660, 69, 173), (313, 716, 124, 92), (554, 621, 46, 34), (86, 603, 31, 78)])),
        ["frost"] = Build(new Profile(
            [(26, 586), (41, 537), (101, 501), (159, 499), (211, 463), (269, 413), (333, 406), (395, 454),
                (436, 429), (489, 365), (553, 364), (561, 380), (579, 442), (590, 445), (600, 625), (624, 543), (644, 511), (720, 507)],
            [(0, 26), (600, 624)],
            [(207, 690, 96, 123), (391, 579, 92, 63), (497, 487, 36, 44), (708, 700, 54, 80)])),
    };

    private readonly BitArray mask;

    public SideTerrain(string map)
    {
        if (!Maps.TryGetValue(map, out var template)) throw new ArgumentOutOfRangeException(nameof(map));
        mask = new BitArray(template);
    }

    private static BitArray Build(Profile p)
    {
        var result = new BitArray(Width * Water);
        for (var x = 0; x < Width; x++)
        {
            var d = Math.Min(x, Width - x);
            if (p.Gaps.Any(g => d >= g.Left && d < g.Right)) continue;
            var index = Array.FindIndex(p.Coast, point => point.X >= d);
            var (x0, y0) = p.Coast[Math.Max(0, index - 1)];
            var (x1, y1) = p.Coast[index];
            var t = (double)(d - x0) / Math.Max(1, x1 - x0);
            var h = y0 + (y1 - y0) * t * t * (3 - 2 * t) + 1.65 * Math.Sin(d * .082) + .62 * Math.Sin(d * .22);
            for (var y = (int)Math.Floor(h + .5); y < Water; y++) result[Width * y + x] = true;
            foreach (var (cx, cy, rx, ry) in p.Arches)
            {
                var u = (d - cx + 3.2 * Math.Sin(d * .086)) / rx;
                if (Math.Abs(u) > 1) continue;
                var extent = Math.Sqrt(1 - u * u) * ry + 2 * Math.Cos(d * .15);
                for (var y = (int)Math.Ceiling(cy - extent); y < Water && y <= cy + extent; y++)
                    result[Width * y + x] = false;
            }
        }
        return result;
    }

    public bool Solid(double x, double y) => x >= 0 && x < Width && y >= 0 && y < Water && mask[Width * (int)y + (int)x];

    public int Surface(int x)
    {
        var y = 0;
        while (y < Water && !Solid(x, y)) y++;
        return y;
    }

    public void Carve(SideCut cut)
    {
        var (x, y, r) = cut;
        for (var row = Math.Max(0, (int)Math.Ceiling(y - r)); row < Water && row <= y + r; row++)
        {
            var span = Math.Sqrt(Math.Max(0, r * r - (row - y) * (row - y)));
            var left = Math.Max(0, (int)Math.Ceiling(x - span));
            var right = Math.Min(Width - 1, (int)Math.Floor(x + span));
            for (var i = left; i <= right; i++) mask[row * Width + i] = false;
        }
    }
}
