using Microsoft.Extensions.AI;
using Microsoft.Extensions.Options;
using Reki.Application.Posts.AI.Safety;

namespace Reki.Application.Posts.AI;

internal sealed class StarContentGenerator(
    IChatClient chatClient,
    IStarAgentInstructions instructions,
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
        var messages = context.GetChatMessages(instructions);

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
