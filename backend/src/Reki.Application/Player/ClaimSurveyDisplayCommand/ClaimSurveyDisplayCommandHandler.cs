using Mediator;

namespace Reki.Application.Player.ClaimSurveyDisplayCommand;

internal sealed class ClaimSurveyDisplayCommandHandler(IPlayerRepository players)
    : ICommandHandler<ClaimSurveyDisplay, bool>
{
    public async ValueTask<bool> Handle(ClaimSurveyDisplay command, CancellationToken cancellationToken) =>
        await players.ClaimSurveyDisplayAsync(command.PlayerId, cancellationToken);
}
