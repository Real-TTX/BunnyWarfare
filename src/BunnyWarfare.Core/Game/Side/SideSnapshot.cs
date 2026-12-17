namespace BunnyWarfare.Game;

// Detached values so an in-flight SignalR message never changes when the simulation advances.
public readonly record struct SideBunny(int Id, string Name, int Team, double X, double Y,
    double Vx, double Vy, bool Grounded, int Hp, int Facing);

public readonly record struct SideShot(double X, double Y, double Vx, double Vy, string Kind);

public readonly record struct SideCut(double X, double Y, int R);

/// <summary>Team totals in seat order. Placement is zero until elimination or victory.</summary>
public readonly record struct SideScore(int Kills, int Damage, int Placement);

public readonly record struct SideEvent(string Type, double X = 0, double Y = 0, int R = 0,
    int Amount = 0, int Id = 0, string? Kind = null);

/// <summary>Terrain edits are append-only. A new client requests the complete list from offset zero.</summary>
public sealed record SideSnapshot(int Turn, double Remaining, double Angle, double Power, bool Charging,
    string Weapon, double Wind, double Stamina, string Phase, int? Winner, int ActiveId,
    SideBunny[] Bunnies, SideShot[] Shots, SideCut[] Cuts, int FromCut, int CutCount);
