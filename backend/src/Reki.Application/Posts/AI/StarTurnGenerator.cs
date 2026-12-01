using System.Runtime.CompilerServices;
using System.Text;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Options;
using Reki.Application.Posts.GenerateReplyCommand;

namespace Reki.Application.Posts.AI;

internal sealed class StarTurnGenerator(
    IChatClient chatClient,
    IOptions<LlmTurnSettings> settings) : IStarTurnGenerator
{
    private readonly ChatOptions _chatOptions = new()
    {
        Temperature = settings.Value.Temperature,
        Reasoning = new()
        {
            Effort = ReasoningEffort.None,
        },
    };

    public async IAsyncEnumerable<ChatResponseUpdate> StreamReplyTurnAsync(
        StarReplyContext context,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        const string policy = """
            Ты пишешь сообщение в публичной соцсети вроде Twitter или Threads.
            Коротко и естественно ответь собеседнику от лица своего персонажа.
            Верни только текст сообщения.
            """;
        var world = context.World;
        var prompt = new StringBuilder()
            .AppendLine(context.Star.GetContextPrompt())
            .AppendLine(world.GetContextPrompt());

        prompt.AppendLine(context.PlayerAddress.GetPlayerNamePolicy(world.Player.Name));
        if (!context.HateEnabled)
        {
            prompt.AppendLine("Без хейта.");
        }

        prompt.AppendLine();
        prompt.AppendLine(context.PlayerText is null ? "Ответь на пост." : "Пост:");
        prompt.Append($"{world.GetAuthorName(context.PostAuthorId)}: {context.PostText}");
        if (context.PlayerText is not null)
        {
            if (context.Branch.Count > 0)
            {
                prompt.AppendLine().AppendLine().AppendLine("Переписка:");
                foreach (var comment in context.Branch)
                {
                    prompt.AppendLine($"{world.GetAuthorName(comment.AuthorId)}: {comment.Text}");
                }
            }

            prompt.AppendLine().AppendLine(context.Additional
                ? "Оставь отдельный комментарий к посту с учётом этой реплики:"
                : "Ответь на комментарий:");
            prompt.Append($"{world.Player.Name}: {context.PlayerText}");
        }

        ChatMessage[] messages = [new(ChatRole.System, policy), new(ChatRole.User, prompt.ToString())];
        await foreach (var update in chatClient.GetStreamingResponseAsync(messages, _chatOptions, cancellationToken))
        {
            yield return update;
        }
    }
}
