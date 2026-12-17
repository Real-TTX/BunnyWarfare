namespace BunnyWarfare.Data;

/// <summary>A resumable 2D series. The checkpoint and the round credited to players commit together.</summary>
public sealed class SideMatch : Entity
{
    public Guid Token { get; set; }
    public long Revision { get; set; }
    public int CreditedRound { get; set; }
    public DateTime ExpiresAt { get; set; }
    public string Checkpoint { get; set; } = string.Empty;
}
