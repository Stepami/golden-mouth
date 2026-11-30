using System.Text.Json.Serialization;
using Reki.Domain.Player;

namespace Reki.Application.Player.Responses;

public sealed record FavoriteSurveyResponse(
    FavoriteSurveyStatus Status,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] FavoriteSurveyChoice? Choice = null);
