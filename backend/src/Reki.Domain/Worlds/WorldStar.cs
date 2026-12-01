namespace Reki.Domain.Worlds;

public sealed record WorldStar(
    StarId Id,
    string Name,
    string Role,
    StarTrait Trait,
    string About,
    string Voice,
    string AvatarSeed,
    string? Reference)
{
    public static readonly WorldStar DeletedAccount = new(
        StarId.From("deleted"),
        "Удалённый аккаунт",
        string.Empty,
        default,
        string.Empty,
        string.Empty,
        string.Empty,
        null);

    public string GetContextPrompt()
    {
        var identity = $"Звезда: {Name}";
        if (!string.IsNullOrWhiteSpace(Reference))
        {
            return $"{identity}{Environment.NewLine}Прототип: {Reference}";
        }

        List<string> lines = [identity];
        if (!string.IsNullOrWhiteSpace(About))
        {
            lines.Add($"О персонаже: {About}");
        }

        if (!string.IsNullOrWhiteSpace(Voice))
        {
            lines.Add($"Манера речи: {Voice}");
        }

        if (!string.IsNullOrWhiteSpace(Role))
        {
            lines.Add($"РольЖ: {Role}");
        }

        return string.Join(Environment.NewLine, lines);
    }
}
