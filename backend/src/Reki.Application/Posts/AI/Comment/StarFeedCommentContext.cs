using Reki.Application.Posts.AI.Feed;
using Reki.Domain.Posts;
using Reki.Domain.Worlds;

namespace Reki.Application.Posts.AI.Comment;

public sealed record StarFeedCommentContext(
    StarFeedContext Feed,
    GamePost SourcePost,
    GameComment SourceComment,
    IReadOnlyList<GameComment> Branch,
    IReadOnlyList<GameComment> ExistingReplies) : IStarFeedContext
{
    public string GetContextPrompt() => Feed.GetContextPrompt();

    public string GetPostPrompt()
    {
        var prompt = Feed.BuildContext(SourcePost.Id);
        prompt.AppendLine().AppendLine("Исходный пост:").AppendLine($"{Feed.World.GetAuthorName(SourcePost.AuthorId)}: {SourcePost.Text}");
        Feed.AppendComments(prompt, "Переписка:", Branch.Where(comment => comment.Id != SourceComment.Id));
        prompt.AppendLine().AppendLine("Комментарий игрока:").AppendLine($"{Feed.World.GetAuthorName(SourceComment.AuthorId)}: {SourceComment.Text}");
        Feed.AppendComments(prompt, "Уже ответили:", ExistingReplies);
        return prompt.AppendLine().Append(StarFeedEvent.From(StarFeedEventType.CommentPublished).GetInstruction()).ToString();
    }
}
