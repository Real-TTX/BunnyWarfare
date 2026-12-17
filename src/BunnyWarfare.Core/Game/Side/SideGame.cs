namespace BunnyWarfare.Game;

/// <summary>
/// Authoritative side-view rules. A room serializes inputs and time updates. Coordinates and
/// 120 Hz physics match side/game.js, so local and networked players see the same aiming guide.
/// </summary>
public sealed partial class SideGame
{
    private const double Step = 1.0 / 120;
    private const double Degrees = Math.PI / 180;
    private const double ChargeTime = 1.65;
    private static readonly string[] Names = ["Klopfer", "Flocke", "Möhrchen", "Bommel", "Schnuffel", "Zottel", "Lotte", "Hops"];
    private static readonly int[] Spawns = [128, 1312, 520, 920, 305, 1135, 675, 765];

    private sealed class Rabbit(int id, int team, int x, int y)
    {
        public readonly int Id = id;
        public readonly int Team = team;
        public int Facing = x < SideTerrain.Width / 2 ? 1 : -1;
        public double X = x, Y = y, Vx, Vy;
        public int Hp = 100;
        public bool Grounded = true;

        public SideBunny Snapshot() => new(Id, Names[Id - 1], Team, X, Y, Vx, Vy, Grounded, Hp, Facing);
    }

    private readonly SideTerrain land;
    private readonly bool[] bots;
    private readonly int[] last;
    private readonly int turnSeconds;
    private readonly Rabbit[] bunnies;
    private readonly List<Shot> shots = [];
    private readonly List<SideEvent> events = [];
    private readonly List<SideCut> cuts = [];
    private Rabbit active = null!;
    private uint seed;
    private double remaining, angle, power, savedPower, wind, stamina, accumulator, pause, move, tilt;
    private bool charging;
    private string weapon = "carrot";
    private string phase = "aim";
    private BotPlan? plan;

    public int Turn { get; private set; }
    public int ActiveTeam => active.Team;
    public bool Over => phase == "over";
    public int? Winner { get; private set; }
    public bool CanAct => phase == "aim" && !bots[ActiveTeam];
    public int CutCount => cuts.Count;

    public SideGame(string map, bool[] bots, int size, int seconds, int seed)
    {
        if (bots.Length is < 2 or > 4) throw new ArgumentOutOfRangeException(nameof(bots));
        if (size is < 1 or > 2) throw new ArgumentOutOfRangeException(nameof(size));
        if (seconds is < 15 or > 120) throw new ArgumentOutOfRangeException(nameof(seconds));
        land = new SideTerrain(map);
        this.bots = [.. bots];
        last = new int[bots.Length];
        turnSeconds = seconds;
        this.seed = unchecked((uint)seed);
        bunnies = new Rabbit[bots.Length * size];
        for (var i = 0; i < bunnies.Length; i++)
        {
            var x = Spawns[i];
            bunnies[i] = new Rabbit(i + 1, i % bots.Length, x, land.Surface(x));
        }
        BeginTurn(Math.Max(0, Array.IndexOf(bots, false)));
    }

    public SideSnapshot Snapshot(int fromCut)
    {
        if (fromCut < 0 || fromCut > cuts.Count) fromCut = 0;
        var changes = new SideCut[cuts.Count - fromCut];
        cuts.CopyTo(fromCut, changes, 0, changes.Length);
        return new SideSnapshot(Turn, remaining, angle, power, charging, weapon, wind, stamina, phase, Winner, active.Id,
            Array.ConvertAll(bunnies, b => b.Snapshot()), [.. shots.Select(s => s.Snapshot())], changes, fromCut, cuts.Count);
    }

    public SideEvent[] DrainEvents()
    {
        var pending = events.ToArray();
        events.Clear();
        return pending;
    }

    private double RandomUnit()
    {
        seed = unchecked(seed * 1664525u + 1013904223u);
        return seed / 4294967296.0;
    }

    private void BeginTurn(int team)
    {
        bool Own(Rabbit b) => b.Team == team && b.Hp > 0;
        active = bunnies.FirstOrDefault(b => Own(b) && b.Id > last[team]) ?? bunnies.First(Own);
        last[team] = active.Id;
        Turn++;
        phase = "aim";
        remaining = turnSeconds;
        stamina = 1;
        wind = Math.Floor(RandomUnit() * 100 - 49.5) / 10;
        angle = 34;
        power = savedPower = 0.6;
        weapon = "carrot";
        move = tilt = 0;
        charging = false;
        plan = null;
        events.Add(new SideEvent("turn", active.X, active.Y - 19, Id: active.Id));
    }

    private bool Alive(int team) => bunnies.Any(b => b.Team == team && b.Hp > 0);

    private bool CheckWinner()
    {
        int? leader = null;
        for (var team = 0; team < bots.Length; team++)
        {
            if (!Alive(team)) continue;
            if (leader != null) return false;
            leader = team;
        }
        Winner = leader;
        phase = "over";
        charging = false;
        shots.Clear();
        events.Add(new SideEvent("over"));
        return true;
    }

    private void EndTurn()
    {
        if (CheckWinner()) return;
        var next = ActiveTeam;
        do next = (next + 1) % bots.Length;
        while (!Alive(next));
        BeginTurn(next);
    }

    public void Surrender(int team)
    {
        if (Over || team < 0 || team >= bots.Length || !Alive(team)) return;
        foreach (var b in bunnies)
            if (b.Team == team) Damage(b, b.Hp);
        if (CheckWinner()) return;
        plan = null;
        if (ActiveTeam == team && phase == "aim") Settle();
    }

    private static double Pitch(double value) => Math.Clamp(value, -80, 85);

    public void Input(string action, double a = 0, double b = 0, string? weapon = null)
    {
        if (!CanAct || !double.IsFinite(a) || !double.IsFinite(b)) return;
        switch (action)
        {
            case "axes":
                move = Math.Clamp(a, -1, 1);
                tilt = Math.Clamp(b, -1, 1);
                break;
            case "aim" when Math.Abs(a) <= 4096 && Math.Abs(b) <= 4096:
                var dx = a - active.X;
                if (dx != 0) active.Facing = Math.Sign(dx);
                angle = Pitch(Math.Atan2(active.Y - 19 - b, Math.Abs(dx)) / Degrees);
                break;
            case "adjust":
                angle = Pitch(angle + Math.Clamp(a, -180, 180));
                break;
            case "jump" when !charging && active.Grounded && stamina >= 0.15:
                active.Vy = -425;
                active.Grounded = false;
                stamina -= 0.15;
                events.Add(new SideEvent("jump", active.X, active.Y - 19, Id: active.Id));
                break;
            case "select" when !charging && weapon is "carrot" or "beet" or "cabbage" or "drill":
                this.weapon = weapon;
                break;
            case "charge" when !charging:
                savedPower = power;
                power = 0;
                charging = true;
                break;
            case "release" when charging:
                Launch();
                break;
            case "clear":
            case "cancel":
                if (action == "clear") move = tilt = 0;
                if (charging) power = savedPower;
                charging = false;
                break;
            case "skip":
                Settle();
                break;
        }
    }

    private void Settle()
    {
        charging = false;
        phase = "settle";
        pause = 0.68;
    }

    public void Update(double seconds)
    {
        if (!double.IsFinite(seconds) || seconds <= 0 || Over) return;
        // Only a room clock supplies the elapsed time. Bound catch-up even after a stalled clock.
        accumulator += Math.Min(600, seconds);
        while (accumulator + 1e-10 >= Step && !Over)
        {
            accumulator -= Step;
            Tick();
        }
    }

    private void Tick()
    {
        if (active.Grounded) active.Vx = 0;
        if (phase == "aim")
        {
            remaining = Math.Max(0, remaining - Step);
            if (remaining < 1e-8) Settle();
            else if (CanAct) HumanStep();
            else BotStep();
        }

        foreach (var bunny in bunnies)
            if (bunny.Hp > 0) MoveBunny(bunny);
        if (phase == "aim" && active.Hp <= 0) Settle();
        if (phase == "flight")
        {
            // New fragments begin flying on the next step.
            for (var i = shots.Count - 1; i >= 0; i--)
                if (MoveShot(shots[i])) shots.RemoveAt(i);
            if (shots.Count == 0) Settle();
        }
        if (phase == "settle")
        {
            pause -= Step;
            if (pause <= 0 && bunnies.All(b => b.Hp <= 0 || b.Grounded)) EndTurn();
        }
    }

    private void HumanStep()
    {
        angle = Pitch(angle + tilt * 53 * Step);
        if (charging)
        {
            power = Math.Min(1, power + Step / ChargeTime);
            if (power > 1 - 1e-8) Launch();
        }
        else if (stamina > 0 && move != 0)
        {
            active.Facing = Math.Sign(move);
            active.Vx = move * 109;
            stamina = Math.Max(0, stamina - Math.Abs(move) * Step / 2.4);
        }
        else if (!active.Grounded) active.Vx *= 0.98;
    }

    private void Damage(Rabbit b, int value)
    {
        var amount = Math.Min(value, b.Hp);
        if (amount <= 0) return;
        b.Hp -= amount;
        events.Add(new SideEvent("damage", b.X, b.Y - 19, Amount: amount, Id: b.Id));
    }

    private void MoveBunny(Rabbit b)
    {
        var dx = b.Vx * Step;
        var steps = (int)Math.Ceiling(Math.Abs(dx));
        for (var i = 0; i < steps; i++)
        {
            var x = b.X + dx / steps;
            var y = b.Y;
            if (b.Grounded)
            {
                while (y > b.Y - 4 && land.Solid(x, y - 1)) y--;
                while (y < b.Y + 4 && !land.Solid(x, y)) y++;
            }
            if (land.Solid(x, y - 1) || land.Solid(x, y - 15) || land.Solid(x, y - 30))
            {
                b.Vx = 0;
                break;
            }
            b.X = x;
            b.Y = y;
        }
        if (b.X < 0 || b.X >= SideTerrain.Width || b.Y >= SideTerrain.Water)
        {
            events.Add(new SideEvent("splash", b.X, SideTerrain.Water, Id: b.Id));
            Damage(b, b.Hp);
            return;
        }
        if (b.Grounded && land.Solid(b.X, b.Y)) return;
        b.Grounded = false;
        b.Vy += Step * 900;
        var dy = b.Vy * Step;
        var count = (int)Math.Ceiling(Math.Abs(dy));
        for (var i = 0; i < count; i++)
        {
            var y = b.Y + dy / count;
            if (dy < 0 && land.Solid(b.X, y - 30))
            {
                b.Vy = 0;
                break;
            }
            if (dy >= 0 && land.Solid(b.X, y))
            {
                b.Y = Math.Floor(y);
                b.Grounded = true;
                if (b.Vy > 575) Damage(b, (int)Math.Ceiling((b.Vy - 575) / 6));
                b.Vx = b.Vy = 0;
                break;
            }
            b.Y = y;
        }
    }
}
