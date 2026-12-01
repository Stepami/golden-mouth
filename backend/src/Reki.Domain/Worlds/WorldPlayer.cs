using Reki.Domain.Player;

namespace Reki.Domain.Worlds;

public sealed class WorldPlayer(
    PlayerId playerId,
    string voice,
    WorldDrama drama,
    string name,
    string role,
    string avatar,
    string? reference,
    long subscribers,
    IReadOnlyList<AchievementProgress> achievements)
{
    private readonly List<AchievementProgress> _achievements = [.. achievements];

    public PlayerId PlayerId { get; private set; } = playerId;

    public string Voice { get; private set; } = voice;

    public WorldDrama Drama { get; private set; } = drama;

    public string Name { get; private set; } = name;

    public string Role { get; private set; } = role;

    public string Avatar { get; private set; } = avatar;

    public string? Reference { get; private set; } = reference;

    public long Subscribers { get; private set; } = subscribers;

    public IReadOnlyList<AchievementProgress> Achievements => field ??= _achievements.AsReadOnly();

    public string GetContextPrompt()
    {
        var detail = string.IsNullOrWhiteSpace(Reference) ? $"Роль: {Role}" : $"Прототип: {Reference}";
        return $"Персонаж игрока: {Name}{Environment.NewLine}{detail}";
    }

    internal bool SetSubscribers(long subscribers)
    {
        if (Subscribers == subscribers)
        {
            return false;
        }

        Subscribers = subscribers;
        return true;
    }

    internal bool UnlockAchievement(string id)
    {
        var changed = false;
        for (var index = 0; index < _achievements.Count; index++)
        {
            var achievement = _achievements[index];
            if (achievement.Id == id && !achievement.IsOpen)
            {
                _achievements[index] = achievement with { IsOpen = true };
                changed = true;
            }
        }

        return changed;
    }

    internal bool UpdateDefinition(WorldPlayer definition)
    {
        var achievementsChanged = _achievements.Count != definition.Achievements.Count;
        for (var index = 0; !achievementsChanged && index < _achievements.Count; index++)
        {
            var current = _achievements[index];
            var incoming = definition.Achievements[index];
            achievementsChanged = current.Id != incoming.Id || current.Emoji != incoming.Emoji ||
                current.Title != incoming.Title || current.IsOpen != IsAchievementOpen(incoming.Id);
        }

        var updatedReference = definition.Reference ?? Reference;
        var changed = Reference != updatedReference || Name != definition.Name || Avatar != definition.Avatar || Role != definition.Role ||
            Voice != definition.Voice || Drama != definition.Drama || achievementsChanged;
        if (!changed)
        {
            return false;
        }

        Name = definition.Name;
        Avatar = definition.Avatar;
        Reference = updatedReference;
        Role = definition.Role;
        Voice = definition.Voice;
        Drama = definition.Drama;
        if (achievementsChanged)
        {
            var updatedAchievements = new List<AchievementProgress>(definition.Achievements.Count);
            foreach (var achievement in definition.Achievements)
            {
                var isOpen = IsAchievementOpen(achievement.Id);
                updatedAchievements.Add(achievement.IsOpen == isOpen ? achievement : achievement with { IsOpen = isOpen });
            }

            _achievements.Clear();
            _achievements.AddRange(updatedAchievements);
        }

        return true;
    }

    private bool IsAchievementOpen(string id)
    {
        foreach (var achievement in _achievements)
        {
            if (achievement.Id == id)
            {
                return achievement.IsOpen;
            }
        }

        return false;
    }
}
