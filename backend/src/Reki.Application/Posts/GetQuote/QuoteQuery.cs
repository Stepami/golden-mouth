using Mediator;
using Reki.Domain.Worlds;

namespace Reki.Application.Posts.GetQuote;

public sealed record QuoteQuery(WorldId WorldId, StarId StarId, string Content) : IQuery<string?>;
