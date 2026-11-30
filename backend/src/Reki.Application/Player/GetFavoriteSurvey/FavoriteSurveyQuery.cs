using Mediator;
using Reki.Application.Player.Responses;
using Reki.Domain.Player;

namespace Reki.Application.Player.GetFavoriteSurvey;

public sealed record FavoriteSurveyQuery(PlayerId PlayerId) : IQuery<FavoriteSurveyResponse>;
