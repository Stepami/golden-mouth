using Reki.Domain.Worlds;

namespace Reki.Application.Posts.Responses;

public sealed record QuoteResponse(QuoteId Id, StarId StarId, WorldId WorldId, string Content);
