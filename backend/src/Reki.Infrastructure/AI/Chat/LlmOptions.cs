using System.ComponentModel.DataAnnotations;

namespace Reki.Infrastructure.AI.Chat;

internal sealed class LlmOptions
{
    public const string SectionName = "Llm";

    [Required]
    public IReadOnlyList<Item> Items { get; init; } = [];

    internal sealed class Item
    {
        [Required]
        public string BaseUrl { get; init; } = string.Empty;

        [Required]
        public string ApiKey { get; init; } = string.Empty;

        [Required]
        public IReadOnlyList<string> Models { get; init; } = [];
    }
}
