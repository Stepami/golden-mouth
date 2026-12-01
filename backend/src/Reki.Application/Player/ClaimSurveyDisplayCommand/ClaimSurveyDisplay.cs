using Mediator;
using Reki.Domain.Player;

namespace Reki.Application.Player.ClaimSurveyDisplayCommand;

public sealed record ClaimSurveyDisplay(PlayerId PlayerId) : ICommand<bool>;
