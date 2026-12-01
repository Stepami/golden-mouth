using Reki.Application.Posts.AI.Feed;
using Reki.Domain.Posts;
using Reki.Domain.Worlds;

namespace Reki.Application.Posts.AI.Post;

public sealed record StarFeedPostContext(
    StarFeedContext Feed,
    GamePost SourcePost,
    IReadOnlyList<GameComment> ExistingReplies) : IStarFeedContext
{
    public string GetContextPrompt() => Feed.GetContextPrompt();

    public string GetPostPrompt()
    {
        var prompt = Feed.BuildContext(SourcePost.Id);
        prompt.AppendLine().AppendLine("Исходный пост:").AppendLine($"{Feed.World.GetAuthorName(SourcePost.AuthorId)}: {SourcePost.Text}");
        Feed.AppendComments(prompt, "Комментарии под постом:", ExistingReplies);
        return prompt.AppendLine().Append(StarFeedEvent.From(StarFeedEventType.PostPublished).GetInstruction()).ToString();
    }
}
