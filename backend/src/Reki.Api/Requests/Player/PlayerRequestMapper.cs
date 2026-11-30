using Reki.Application.Player;
using Reki.Application.Player.ClaimPlusInterestCommand;
using Reki.Application.Player.OnboardPlayerCommand;
using Reki.Application.Player.SaveFavoriteSurveyCommand;
using Reki.Application.Player.UpdateSettingsCommand;
using Reki.Domain.Player;
using Riok.Mapperly.Abstractions;

namespace Reki.Api.Requests.Player;

[Mapper]
internal static partial class PlayerRequestMapper
{
    public static partial OnboardPlayer ToOnboardPlayer(this OnboardingRequest source, ExternalUserId externalUserId);

    public static partial UpdateSettings ToUpdateSettings(this UpdateSettingsRequest source);

    public static SaveFavoriteSurvey ToSaveFavoriteSurvey(this SaveFavoriteSurveyRequest source, PlayerId playerId) =>
        new(playerId, new FavoriteSurveyDecision(source.Choice, source.Text?.Trim()));

    public static ClaimPlusInterest ToClaimPlusInterest(this PlusInterestRequest? source) => new(source?.Interest ?? true);
}
