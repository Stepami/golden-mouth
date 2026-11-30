using Mediator;
using Reki.Application.Exceptions;
using Reki.Application.RekiContext;

namespace Reki.Application.Posts.GetQuote;

internal sealed class QuoteQueryHandler(IRekiContextAccessor contextAccessor, IQuoteSearch quotes)
    : IQueryHandler<QuoteQuery, string?>
{
    public async ValueTask<string?> Handle(QuoteQuery query, CancellationToken cancellationToken)
    {
        var world = (await contextAccessor.Context.Worlds).GetValueOrDefault(query.WorldId)
            ?? throw new ResourceNotFoundException("World not found.");
        return world.TemplateId is { } templateId
            ? await quotes.FindAsync(templateId, query.StarId, query.Content, cancellationToken)
            : null;
    }
}
