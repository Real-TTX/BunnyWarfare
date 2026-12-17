using System.Text.Json;
using BunnyWarfare.Data;
using BunnyWarfare.Game;
using Microsoft.EntityFrameworkCore;

namespace BunnyWarfare.Business;

/// <summary>Save a complete 2D checkpoint and award each round once, even after an uncertain commit or a restart.</summary>
internal static class SideMatchLogic
{
    internal static async Task<List<SideMatch>> LoadAsync(AppDbContext db, Actor actor, DateTime now, CancellationToken ct)
    {
        Guard.Admin(actor);
        return await db.SideMatches.AsNoTracking().Where(s => s.ExpiresAt > now)
            .OrderByDescending(s => s.UpdateDate).ToListAsync(ct);
    }

    internal static async Task ExpireAsync(AppDbContext db, Actor actor, DateTime now, CancellationToken ct)
    {
        Guard.Admin(actor);
        var expired = db.SideMatches.Where(s => s.ExpiresAt <= now);
        if (db.Database.IsRelational()) await expired.ExecuteDeleteAsync(ct);
        else
        {
            db.RemoveRange(await expired.ToListAsync(ct));
            await db.SaveChangesAsync(ct);
        }
    }

    internal static SideCheckpoint Read(SideMatch row)
    {
        var save = JsonSerializer.Deserialize<SideCheckpoint>(row.Checkpoint);
        if (save == null || row.Token != save.Token || row.Revision != save.Revision)
            throw new InvalidDataException("Mismatched 2D save.");
        return save;
    }

    internal static async Task<SideReward?[]?> SaveAsync(AppDbContext db, Actor actor, SideCheckpoint save)
    {
        Guard.Admin(actor);
        var final = save.Status == "over" && save.Game is { HasFired: true };
        await using var tx = final && db.Database.IsRelational() ? await db.Database.BeginTransactionAsync() : null;
        var row = await db.SideMatches.SingleOrDefaultAsync(m => m.Token == save.Token);
        if (row == null)
        {
            row = new SideMatch { Token = save.Token };
            db.SideMatches.Add(row);
        }
        else if (row.Revision >= save.Revision || row.CreditedRound > save.Round)
        {
            return Read(row).Rewards;
        }

        // Revision is an EF concurrency token. If another writer has committed the same
        // result, a conflicting write rolls the entire transaction back, including XP.
        var rewards = save.Rewards;
        if (final)
        {
            if (row.CreditedRound < save.Round)
            {
                rewards = await CreditAsync(db, actor, save);
                row.CreditedRound = save.Round;
            }
            else rewards = Read(row).Rewards;
        }

        row.Revision = save.Revision;
        row.ExpiresAt = save.Closed ? DateTime.UtcNow.AddMinutes(10) : save.ExpiresAt;
        row.Checkpoint = JsonSerializer.Serialize(save with { Rewards = rewards });
        await db.ActingAs(actor.AuditId).SaveChangesAsync();

        if (rewards != null && final && save.Rewards == null)
        {
            // Derive ranks after the whole roster has been updated, using the same
            // ordering as the account screen. Guests level up but have no public rank.
            for (var i = 0; i < rewards.Length; i++)
            {
                if (rewards[i] is not { } reward || save.Seats[i].PlayerId is not long id) continue;
                var stats = await PlayerLogic.StatsAsync(db, new Actor(id, save.Seats[i].Name, false));
                rewards[i] = reward with { Rank = stats.Rank };
            }
            row.Checkpoint = JsonSerializer.Serialize(save with { Rewards = rewards });
            await db.SaveChangesAsync();
        }
        if (tx != null) await tx.CommitAsync();
        return rewards;
    }

    private static async Task<SideReward?[]> CreditAsync(AppDbContext db, Actor actor, SideCheckpoint save)
    {
        var game = save.Game!;
        var players = await PlayerLogic.ForResultsAsync(db, actor,
            save.Seats.Where(s => s.PlayerId.HasValue).Select(s => s.PlayerId!.Value).Distinct().ToArray());
        var rewards = new SideReward?[save.Seats.Length];
        for (var i = 0; i < save.Seats.Length; i++)
        {
            var seat = save.Seats[i];
            if (seat.PlayerId is not long id || !players.Remove(id, out var player)) continue;
            var before = Progress.Of(player);
            // Once a bot takes over, only the human's own hits count. A bot win
            // cannot be claimed as a player win.
            var score = seat.BeforeBot ?? game.Scores[i];
            var won = !seat.BeforeBot.HasValue && game.State.Winner == i;
            var place = seat.BeforeBot.HasValue ? save.Seats.Length : game.Scores[i].Placement;
            var xp = PlayerRules.AddMatch(player, won, place, score.Kills, score.Damage);
            var after = Progress.Of(player);
            var unlocks = Cosmetics.NewlyUnlocked(before, after).Select(u => u.Name).ToArray();
            rewards[i] = new SideReward(xp, after.Level, 0, unlocks);
        }
        return rewards;
    }
}
