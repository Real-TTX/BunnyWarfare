namespace BunnyWarfare.Game;

public sealed record SideBotPlan(int Facing, double Angle, double Power, string Weapon);

/// <summary>Internal flight timers in the same order as the shots in the visible frame.</summary>
public readonly record struct SideFlight(double Age, int Bounces, double Tunnel, double NextCut);

/// <summary>
/// Server-side checkpoint. The full visible frame carries the terrain history and the
/// remaining fields capture the information a client never needs to predict or supply.
/// </summary>
public sealed record SideGameSave(int Version, string Map, bool[] Bots, int Size, int Seconds, uint Seed,
    int[] Last, SideSnapshot State, SideFlight[] Flights, SideEvent[] Events, SideScore[] Scores, bool HasFired,
    double Move, double Tilt, double SavedPower, double Accumulator, double Pause, double BotStart, SideBotPlan? Plan);

public sealed partial class SideGame
{
    private const int SaveVersion = 1;

    /// <summary>Capture a detached checkpoint without draining pending events or advancing the clock.</summary>
    public SideGameSave Save() => new(SaveVersion, map, [.. bots], bunnies.Length / bots.Length, turnSeconds, seed,
        [.. last], Snapshot(0), [.. shots.Select(s => new SideFlight(s.Age, s.Bounces, s.Tunnel, s.NextCut))],
        [.. events], Scores(), HasFired, move, tilt, savedPower, accumulator, pause, botStart, plan);

    public static SideGame Restore(SideGameSave data)
    {
        ArgumentNullException.ThrowIfNull(data);
        if (data.Version != SaveVersion)
            throw new InvalidDataException($"Unsupported 2D checkpoint version {data.Version}.");

        var state = data.State;
        if (string.IsNullOrEmpty(data.Map) || data.Bots is not { Length: >= 2 and <= 4 } ||
            data.Last?.Length != data.Bots.Length || data.Scores?.Length != data.Bots.Length ||
            data.Events is null || state is null || state.Bunnies is null || state.Shots is null ||
            state.Bunnies.Length != data.Bots.Length * data.Size || data.Flights?.Length != state.Shots.Length ||
            state.ActiveId < 1 || state.ActiveId > state.Bunnies.Length || state.Turn < 1 ||
            state.Winner < 0 || state.Winner >= data.Bots.Length ||
            state.Phase is not ("aim" or "flight" or "settle" or "over") ||
            (state.Phase == "flight") != (state.Shots.Length > 0) ||
            state.FromCut != 0 || state.Cuts?.Length != state.CutCount)
            throw new InvalidDataException("Incomplete 2D checkpoint.");

        var game = new SideGame(data.Map, data.Bots, data.Size, data.Seconds)
        {
            seed = data.Seed,
            move = data.Move,
            tilt = data.Tilt,
            savedPower = data.SavedPower,
            accumulator = data.Accumulator,
            pause = data.Pause,
            botStart = data.BotStart,
            plan = data.Plan,
            HasFired = data.HasFired,
            Turn = state.Turn,
            remaining = state.Remaining,
            angle = state.Angle,
            power = state.Power,
            charging = state.Charging,
            weapon = state.Weapon,
            wind = state.Wind,
            stamina = state.Stamina,
            phase = state.Phase,
            Winner = state.Winner,
        };
        data.Last.CopyTo(game.last, 0);
        data.Scores.CopyTo(game.scores, 0);
        game.events.AddRange(data.Events);
        foreach (var cut in state.Cuts)
        {
            if (cut.R is < 1 or > 98) throw new InvalidDataException("Invalid 2D terrain cut.");
            game.Carve(cut);
        }
        for (var i = 0; i < state.Bunnies.Length; i++)
        {
            var source = state.Bunnies[i];
            var b = game.bunnies[i];
            if (source.Team != b.Team || source.Id != b.Id || source.Hp is < 0 or > 100)
                throw new InvalidDataException("Invalid 2D team layout.");
            b.X = source.X;
            b.Y = source.Y;
            b.Vx = source.Vx;
            b.Vy = source.Vy;
            b.Grounded = source.Grounded;
            b.Hp = source.Hp;
            b.Facing = source.Facing;
        }
        game.active = game.bunnies[state.ActiveId - 1];
        for (var i = 0; i < state.Shots.Length; i++)
        {
            var shot = state.Shots[i];
            var timers = data.Flights[i];
            game.shots.Add(new Shot(shot.Kind, shot.X, shot.Y, shot.Vx, shot.Vy)
            {
                Age = timers.Age,
                Bounces = timers.Bounces,
                Tunnel = timers.Tunnel,
                NextCut = timers.NextCut,
            });
        }
        return game;
    }
}
