using System.ComponentModel.DataAnnotations;
using Reki.Domain.Player;

namespace Reki.Api.Requests.Player;

public sealed record SaveFavoriteSurveyRequest : IValidatableObject
{
    public required FavoriteSurveyDecisionStatus Status { get; init; }

    public FavoriteSurveyChoice? Choice { get; init; }

    public string? Text { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (Status == FavoriteSurveyDecisionStatus.Skipped && Choice is null && Text is null)
        {
            yield break;
        }

        if (Status != FavoriteSurveyDecisionStatus.Answered || Choice is not { } choice || !Enum.IsDefined(choice))
        {
            yield return new ValidationResult("Provide either an answer with a valid choice or a skip without an answer.", [nameof(Status), nameof(Choice)]);
            yield break;
        }

        if (choice == FavoriteSurveyChoice.Own ? Text?.Trim().Length is not (>= 1 and <= 500) : Text is not null)
        {
            yield return new ValidationResult("Only the own choice accepts text, which must be 1 to 500 characters after trimming.", [nameof(Text)]);
        }
    }
}
