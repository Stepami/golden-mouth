using Mediator;
using Reki.Application.RekiContext;
using Reki.Domain.Worlds;

namespace Reki.Application.Posts.GetQuote;

internal sealed class QuoteQueryHandler(IRekiContextAccessor contextAccessor, IQuoteSearch quotes)
    : IQueryHandler<QuoteQuery, Quote?>
{
    public async ValueTask<Quote?> Handle(QuoteQuery query, CancellationToken cancellationToken)
    {
        var world = (await contextAccessor.Context.Worlds).GetValueOrDefault(query.WorldId);
        return world?.TemplateId is { } templateId
            ? await quotes.FindAsync(templateId, query.StarId, query.Content, cancellationToken)
            : null;
    }
}
