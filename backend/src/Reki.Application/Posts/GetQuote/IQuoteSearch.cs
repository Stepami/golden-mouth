using Reki.Domain.Worlds;

namespace Reki.Application.Posts.GetQuote;

public interface IQuoteSearch
{
    ValueTask<string?> FindAsync(WorldId templateId, StarId starId, string content, CancellationToken cancellationToken);
}
