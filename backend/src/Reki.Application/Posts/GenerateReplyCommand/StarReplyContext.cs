using Reki.Domain.Player;
using Reki.Domain.Posts;
using Reki.Domain.Worlds;

namespace Reki.Application.Posts.GenerateReplyCommand;

public sealed record StarReplyContext(
    World World,
    WorldStar Star,
    Address PlayerAddress,
    AuthorId PostAuthorId,
    string PostText,
    IReadOnlyList<GameComment> Branch,
    string? PlayerText,
    bool HateEnabled,
    bool Additional = false);
