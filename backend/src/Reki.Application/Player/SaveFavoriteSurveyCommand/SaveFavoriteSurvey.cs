using Mediator;
using Reki.Application.Player.Responses;
using Reki.Domain.Player;

namespace Reki.Application.Player.SaveFavoriteSurveyCommand;

public sealed record SaveFavoriteSurvey(
    PlayerId PlayerId,
    FavoriteSurveyDecision Decision) : ICommand<FavoriteSurveyResponse>;
