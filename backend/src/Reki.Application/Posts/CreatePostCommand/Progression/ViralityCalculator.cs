using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;
using Reki.Application.Balance;
using Reki.Application.Player;
using Reki.Domain.Bonuses;
using Reki.Domain.Posts;
using Reki.Domain.Worlds;

namespace Reki.Application.Posts.CreatePostCommand.Progression;

internal sealed class ViralityCalculator(IOptionsMonitor<GameBalance> balance, IBonusRepository bonuses)
{
    public async Task<(Result Actual, Result? WithPurchasedBooster)> CalculateAsync(
        GamePost post,
        PostScore turn,
        World world,
        CancellationToken cancellationToken)
    {
        if (post.RepostId is not null)
        {
            return (new(PostViralityStatus.None), null);
        }

        if (turn.IsFlop)
        {
            var guard = await bonuses.TryClaimBonus<FlopGuardBonus>(post.OwnerId, cancellationToken);
            return guard is null
                ? (new(PostViralityStatus.Flop), new(PostViralityStatus.FlopGuard, ViewsAdder: BoosterPack.FlopGuardExtraViews))
                : (new(PostViralityStatus.FlopGuard, ViewsAdder: guard.Adder), null);
        }

        if (IsNaturallyViral(post, turn, world))
        {
            return (new(
                PostViralityStatus.Viral,
                Multiplier: balance.CurrentValue.Difficulties[world.Difficulty].ViralMultiplier), null);
        }

        var card = await bonuses.TryClaimBonus<ViralCardBonus>(post.OwnerId, cancellationToken);
        return card is null
            ? (new(PostViralityStatus.None), GetViralCardResult(BoosterPack.ViralCardMultiplier))
            : (GetViralCardResult(card.Multiplier), null);
    }

    private static double StableRoll(GamePost post)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes($"{post.Id}:viral"));
        var value = BinaryPrimitives.ReadUInt64LittleEndian(hash);
        return value / (double)ulong.MaxValue;
    }

    private Result GetViralCardResult(int cardMultiplier) =>
        new(PostViralityStatus.ViralCard, cardMultiplier * balance.CurrentValue.Viral.Multiplier);

    private bool IsNaturallyViral(GamePost post, PostScore turn, World world)
    {
        var currentBalance = balance.CurrentValue;
        var chance =
            (currentBalance.Viral.BaseChance + (currentBalance.Viral.ChancePerQuality * turn.Quality) +
             (turn.PositiveEmotion ? currentBalance.Viral.EmotionBonus : 0)) *
            currentBalance.Difficulties[world.Difficulty].ViralMultiplier;
        return StableRoll(post) < Math.Clamp(chance, 0, 1);
    }

    internal sealed record Result(PostViralityStatus Virality, int Multiplier = 1, int ViewsAdder = 0)
    {
        public long ApplyToViews(long baseViews) => (baseViews * Multiplier) + ViewsAdder;
    }
}
