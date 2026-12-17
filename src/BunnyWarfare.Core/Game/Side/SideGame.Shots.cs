namespace BunnyWarfare.Game;

public sealed partial class SideGame
{
    private const double Gravity = 540;

    private sealed class Shot(string kind, double x, double y, double vx, double vy)
    {
        public readonly string Kind = kind;
        public double X = x, Y = y, Vx = vx, Vy = vy;
        public double Age, NextCut;
        public int Bounces;
        public double Tunnel = -1;

        public SideShot Snapshot() => new(X, Y, Vx, Vy, Kind);
    }

    private enum Hit { None, Miss, Water, Land, Bunny }

    private static double Length(double x, double y) => Math.Sqrt(x * x + y * y);

    private Shot Projectile(double elevation, double strength, int facing, string kind)
    {
        var vx = Math.Cos(elevation * Degrees) * facing;
        var vy = -Math.Sin(elevation * Degrees);
        var speed = 140 + 815 * strength;
        return new Shot(kind, active.X + 13 * vx, active.Y - 19 + 13 * vy, speed * vx, speed * vy);
    }

    private void Launch()
    {
        phase = "flight";
        charging = false;
        var shot = Projectile(angle, power, active.Facing, weapon);
        shots.Add(shot);
        events.Add(new SideEvent("launch", shot.X, shot.Y, Kind: shot.Kind));
    }

    // Shared between a flying shot and the bot's trial arcs. Match side/game.js exactly,
    // including the two-pixel collision sampling interval used by the local preview.
    private Hit Trace(Shot shot)
    {
        shot.Age += Step;
        shot.Vx += Step * wind * 11;
        shot.Vy += Step * Gravity;
        var steps = Math.Max(1, (int)Math.Ceiling(Length(shot.Vx, shot.Vy) * Step / 2));
        for (var i = 0; i < steps; i++)
        {
            shot.X += shot.Vx * Step / steps;
            shot.Y += shot.Vy * Step / steps;
            if (shot.X < 0 || shot.X >= SideTerrain.Width || shot.Age > 6) return Hit.Miss;
            if (shot.Y >= SideTerrain.Water) return Hit.Water;
            if (land.Solid(shot.X, shot.Y)) return Hit.Land;
            foreach (var b in bunnies)
            {
                if (b.Hp <= 0 || (b == active && shot.Age < 0.12 && shot.Kind != "leaf")) continue;
                var dx = b.X - shot.X;
                var dy = b.Y - 19 - shot.Y;
                if (dx * dx + dy * dy <= 18 * 18) return Hit.Bunny;
            }
        }
        return Hit.None;
    }

    private void Carve(SideCut cut)
    {
        land.Carve(cut);
        cuts.Add(cut);
    }

    private bool MoveShot(Shot s)
    {
        if (s.Tunnel >= 0)
        {
            s.X += s.Vx * Step;
            s.Y += s.Vy * Step;
            s.Tunnel += Step;
            if (s.Tunnel >= 0.44 || s.Y >= SideTerrain.Water)
            {
                Blast(s);
                return true;
            }
            if (s.Tunnel >= s.NextCut)
            {
                Carve(new SideCut(s.X, s.Y, 15));
                s.NextCut += 0.045;
            }
            return false;
        }

        var x = s.X;
        var y = s.Y;
        var hit = Trace(s);
        if (hit == Hit.Miss) return true;
        if (hit == Hit.Water)
        {
            events.Add(new SideEvent("splash", s.X, SideTerrain.Water));
            return true;
        }
        if (s.Kind == "beet" && hit != Hit.Bunny && s.Age < 2.8)
        {
            if (hit == Hit.Land)
            {
                s.X = x;
                s.Y = y;
                if (++s.Bounces > 6) s.Vx = s.Vy = 0;
                else if (land.Solid(x + Math.Sign(s.Vx) * 5, y))
                {
                    s.Vx *= -0.5;
                    s.Vy *= 0.7;
                }
                else
                {
                    s.Vx *= 0.61;
                    s.Vy *= -0.56;
                }
            }
            return false;
        }
        if (s.Kind == "drill" && hit == Hit.Land)
        {
            var scale = 200 / Length(s.Vx, s.Vy);
            s.Vx *= scale;
            s.Vy *= scale;
            s.Tunnel = 0;
            return false;
        }
        if (hit == Hit.None && s.Kind != "beet") return false;
        Blast(s);
        if (s.Kind == "cabbage")
        {
            for (var j = -2; j <= 2; j++)
                shots.Add(new Shot("leaf", s.X, s.Y, j * 88, -192 - RandomUnit() * 77));
        }
        return true;
    }

    private void Blast(Shot s)
    {
        var (radius, damage, kick) = s.Kind switch
        {
            "carrot" => (83, 55, 307),
            "beet" => (98, 66, 355),
            "cabbage" => (57, 33, 201),
            "leaf" => (39, 19, 110),
            "drill" => (77, 49, 245),
            _ => throw new InvalidOperationException("Unknown side-view shot"),
        };
        Carve(new SideCut(s.X, s.Y, radius));
        events.Add(new SideEvent("blast", s.X, s.Y, radius, Kind: s.Kind));
        foreach (var b in bunnies)
        {
            if (b.Hp <= 0) continue;
            var dx = b.X - s.X;
            var distance = Length(dx, b.Y - 19 - s.Y);
            var weight = Math.Clamp(1 - (distance - 19) / radius, 0, 1);
            if (weight <= 0) continue;
            Damage(b, (int)Math.Ceiling(weight * damage));
            var force = kick * Math.Sqrt(weight);
            b.Vx += (dx == 0 ? active.Facing : Math.Sign(dx)) * force * 0.35;
            b.Vy = -force * 0.76;
            b.Grounded = false;
        }
    }

    private sealed record BotPlan(int Facing, double Angle, double Power, string Weapon);

    private void BotStep()
    {
        var elapsed = turnSeconds - remaining;
        if (elapsed < 0.65 || !active.Grounded) return;
        plan ??= ChooseShot();
        active.Facing = plan.Facing;
        weapon = plan.Weapon;
        angle += (plan.Angle - angle) * 0.07;
        if (elapsed < 1.5) return;
        charging = true;
        power = Math.Min(plan.Power, (elapsed - 1.5) / ChargeTime);
        if (power >= plan.Power) Launch();
    }

    private BotPlan ChooseShot()
    {
        var best = double.PositiveInfinity;
        var choice = new BotPlan(1, 34, 0.6, "carrot");
        foreach (var target in bunnies)
        {
            if (target.Hp <= 0 || target.Team == ActiveTeam) continue;
            var priority = RandomUnit() * 38;
            for (var time = 0.3; time <= 3.8; time += 0.18)
            {
                var vx = (target.X - active.X) / time - wind * 11 * time / 2;
                var vy = (target.Y - active.Y) / time - Gravity * time / 2;
                var elevation = Pitch(Math.Atan2(-vy, Math.Abs(vx)) / Degrees);
                var strength = Math.Clamp((Length(vx, vy) - 140) / 815, 0.03, 1);
                var facing = vx < 0 ? -1 : 1;
                var shot = Projectile(elevation, strength, facing, "carrot");
                Hit hit;
                do hit = Trace(shot);
                while (hit == Hit.None);
                var range = Length(shot.X - target.X, shot.Y - target.Y + 19);
                var self = Length(shot.X - active.X, shot.Y - active.Y + 19);
                var score = range + priority + Math.Max(0, 112 - self) * 4 +
                    (hit is Hit.Miss or Hit.Water ? 350 : 0) + RandomUnit() * 15;
                if (score >= best) continue;
                best = score;
                choice = new BotPlan(facing, elevation, strength, hit == Hit.Land && range > 75 ? "drill" : "carrot");
            }
        }
        var roll = RandomUnit();
        return choice with
        {
            Weapon = choice.Weapon == "drill" ? "drill" : roll < 0.19 ? "cabbage" : roll < 0.35 ? "beet" : "carrot",
            Angle = Pitch(choice.Angle + (RandomUnit() - 0.5) * 4),
            Power = Math.Clamp(choice.Power + (RandomUnit() - 0.5) * 0.045, 0.03, 1),
        };
    }
}
