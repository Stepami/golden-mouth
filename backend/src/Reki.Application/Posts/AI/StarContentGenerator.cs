using Microsoft.Extensions.AI;
using Microsoft.Extensions.Options;
using Reki.Application.Posts.AI.Safety;

namespace Reki.Application.Posts.AI;

internal sealed class StarContentGenerator(
    IChatClient chatClient,
    IOptions<LlmTurnSettings> settings) : IStarContentGenerator
{
    private readonly ChatOptions _chatOptions = new()
    {
        Temperature = settings.Value.Temperature,
        Reasoning = new()
        {
            Effort = ReasoningEffort.None,
        },
    };

    public async ValueTask<string?> GenerateContentAsync(IStarFeedContext context, CancellationToken cancellationToken)
    {
        const string policy = """
            Ты ведёшь канал в публичной соцсети вроде Twitter или Threads.
            Напиши от лица своего персонажа один короткий абзац для читателей канала.
            Верни только текст поста. Не добавляй имя, двоеточие или подпись - это показано в интерфейсе.
            """;
        ChatMessage[] messages =
        [
            new(ChatRole.System, policy),
            new(ChatRole.System, context.GetContextPrompt()),
            new(ChatRole.User, context.GetPostPrompt()),
        ];

        var response = await chatClient.GetResponseAsync(
            messages,
            _chatOptions,
            cancellationToken);
        var text = response.Text.Trim();
        return !string.IsNullOrWhiteSpace(text) && text.Length <= 1000 && PlayerSafetyGuard.IsOutputAllowed(text)
            ? text
            : null;
    }
}
