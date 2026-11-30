using Mediator;
using Reki.Application.Player.Responses;

namespace Reki.Application.Player.GetFavoriteSurvey;

internal sealed class FavoriteSurveyQueryHandler(IPlayerRepository players)
    : IQueryHandler<FavoriteSurveyQuery, FavoriteSurveyResponse>
{
    public async ValueTask<FavoriteSurveyResponse> Handle(FavoriteSurveyQuery query, CancellationToken cancellationToken) =>
        (await players.GetFavoriteSurveyAsync(query.PlayerId, cancellationToken)).ToFavoriteSurveyResponse();
}
