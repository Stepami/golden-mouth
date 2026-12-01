namespace Reki.Domain.Worlds;

public sealed record Quote(QuoteId Id, StarId StarId, WorldId WorldId, string Content);
