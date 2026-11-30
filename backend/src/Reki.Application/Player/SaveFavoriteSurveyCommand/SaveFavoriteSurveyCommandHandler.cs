using Mediator;
using Reki.Application.Exceptions;
using Reki.Application.Player.Responses;

namespace Reki.Application.Player.SaveFavoriteSurveyCommand;

internal sealed class SaveFavoriteSurveyCommandHandler(IPlayerRepository players)
    : ICommandHandler<SaveFavoriteSurvey, FavoriteSurveyResponse>
{
    public async ValueTask<FavoriteSurveyResponse> Handle(SaveFavoriteSurvey command, CancellationToken cancellationToken)
    {
        var result = await players.SaveFavoriteSurveyAsync(command.PlayerId, command.Decision, cancellationToken)
                     ?? throw new ResourceNotFoundException("Player not found.");
        return result.ToFavoriteSurveyResponse();
    }
}
