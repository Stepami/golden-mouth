using Mediator;
using Reki.Application.Exceptions;
using Reki.Application.RekiContext;
using Reki.Application.Telemetry;
using Reki.Domain.Bonuses;
using Reki.Domain.Player;

namespace Reki.Application.Player.GetBoosterCommand;

internal sealed class GetBoosterCommandHandler(
    IRekiContextAccessor rekiContextAccessor,
    IUnitOfWork unitOfWork,
    IPlayerRepository playerRepository,
    IBonusRepository bonusRepository,
    ProductTelemetry telemetry) : ICommandHandler<GetBooster, bool>
{
    public async ValueTask<bool> Handle(GetBooster command, CancellationToken cancellationToken)
    {
        var playerId = rekiContextAccessor.Context.PlayerId;
        var purchaser = await unitOfWork.ExecuteAsync<PlayerProfile?>(
            async token =>
            {
                var player = await playerRepository.GetPlayerAsync(playerId, token)
                    ?? throw new ResourceNotFoundException("Player not found.");
                if (!player.TrySpendCrystals(BoosterPack.CrystalCost))
                {
                    return null;
                }

                List<Bonus> cards = [];
                for (var index = 0; index < BoosterPack.ChargesPerKind; index++)
                {
                    cards.Add(new ViralCardBonus(BonusId.New(), player.Id, BoosterPack.ViralCardMultiplier));
                    cards.Add(new FlopGuardBonus(BonusId.New(), player.Id, BoosterPack.FlopGuardExtraViews));
                }

                await playerRepository.ReplacePlayerAsync(player, token);
                await bonusRepository.InsertBonusesAsync(cards, token);
                return player;
            },
            cancellationToken);

        if (purchaser is null)
        {
            return false;
        }

        telemetry.TrackPlayer(purchaser, "booster_pack_purchased", new Dictionary<string, string> { ["kind"] = "pack" });
        return true;
    }
}
