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
        var identity = $"Ты — {Name}.";
        if (!string.IsNullOrWhiteSpace(Reference))
        {
            return $"{identity}{Environment.NewLine}Твой прототип: {Reference}.";
        }

        List<string> lines = [identity];
        if (!string.IsNullOrWhiteSpace(About))
        {
            lines.Add($"О тебе: {About}");
        }

        if (!string.IsNullOrWhiteSpace(Voice))
        {
            lines.Add($"Как ты говоришь: {Voice}");
        }

        return string.Join(Environment.NewLine, lines);
    }
}
