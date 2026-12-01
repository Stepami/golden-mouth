using System.Text;
using Reki.Domain.Player;
using Reki.Domain.Posts;
using Reki.Domain.Worlds;

namespace Reki.Application.Posts.AI.Feed;

public sealed record StarFeedContext(
    World World,
    WorldStar Star,
    Address PlayerAddress,
    IReadOnlyList<GamePost> OwnPosts,
    IReadOnlyList<GamePost> RecentPosts) : IStarFeedContext
{
    public string GetPostPrompt()
    {
        var prompt = BuildContext();
        if (OwnPosts.Count == 0 && RecentPosts.Count == 0 && !string.IsNullOrWhiteSpace(World.Interface.FirstContext))
        {
            prompt.AppendLine().AppendLine($"Стартовая ситуация: {World.Interface.FirstContext}");
        }

        return prompt.AppendLine().Append(StarFeedEvent.From(StarFeedEventType.FeedOpened).GetInstruction()).ToString();
    }

    internal StringBuilder BuildContext(PostId? sourceId = null)
    {
        var prompt = new StringBuilder()
            .AppendLine(Star.GetContextPrompt())
            .AppendLine(World.GetContextPrompt())
            .AppendLine(PlayerAddress.GetPlayerNamePolicy(World.Player.Name));
        var seen = new HashSet<PostId>();
        if (sourceId is { } id)
        {
            seen.Add(id);
        }

        AppendSection(prompt, "Твои недавние посты. Выбери другую мысль или действие:", OwnPosts.Where(post => seen.Add(post.Id)).Select(post => post.Text));
        AppendSection(prompt, "Что пишут в ленте:", RecentPosts.Where(post => seen.Add(post.Id)).Select(post => $"{World.GetAuthorName(post.AuthorId)}: {post.Text}"));
        return prompt;
    }

    internal void AppendComments(StringBuilder prompt, string heading, IEnumerable<GameComment> comments) =>
        AppendSection(prompt, heading, comments.Select(comment => $"{World.GetAuthorName(comment.AuthorId)}: {comment.Text}"));

    private static void AppendSection(StringBuilder prompt, string heading, IEnumerable<string> lines)
    {
        var text = string.Join(Environment.NewLine, lines);
        if (text.Length > 0)
        {
            prompt.AppendLine().AppendLine(heading).AppendLine(text);
        }
    }
}
