using Reki.Domain.Player;

namespace Reki.Application.Player;

public sealed record FavoriteSurveyDecision(FavoriteSurveyChoice? Choice, string? Text);
