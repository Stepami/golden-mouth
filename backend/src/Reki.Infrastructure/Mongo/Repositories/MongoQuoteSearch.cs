using Microsoft.Extensions.AI;
using MongoDB.Bson;
using MongoDB.Driver;
using Reki.Application.Posts.GetQuote;
using Reki.Domain.Worlds;

namespace Reki.Infrastructure.Mongo.Repositories;

internal sealed class MongoQuoteSearch(
    IMongoDatabase database,
    IEmbeddingGenerator<string, Embedding<float>> embeddingGenerator) : IQuoteSearch
{
    private const double MinimumCosineSimilarity = 0.65;

    public async ValueTask<Quote?> FindAsync(WorldId templateId, StarId starId, string content, CancellationToken cancellationToken)
    {
        var embedding = await embeddingGenerator.GenerateVectorAsync(content, cancellationToken: cancellationToken);
        var quotes = database.GetCollection<Quote>(MongoCollections.Quotes);
        var filter = Builders<Quote>.Filter.Eq(quote => quote.WorldId, templateId) &
                     Builders<Quote>.Filter.Eq(quote => quote.StarId, starId);
        var match = filter.Render(new RenderArgs<Quote>(quotes.DocumentSerializer, quotes.Settings.SerializerRegistry));
        var pipeline = new[]
        {
            new BsonDocument("$vectorSearch", new BsonDocument
            {
                { "index", "ix_quotes_embedding" },
                { "path", "_embedding" },
                { "queryVector", new BsonArray(embedding.ToArray()) },
                { "exact", true },
                { "limit", 1 },
                { "filter", match },
            }),
            new BsonDocument("$project", new BsonDocument
            {
                { "StarId", 1 },
                { "WorldId", 1 },
                { "Content", 1 },
                { "score", new BsonDocument("$meta", "vectorSearchScore") },
            }),
            new BsonDocument("$match", new BsonDocument("score", new BsonDocument("$gte", (MinimumCosineSimilarity + 1) / 2))),
            new BsonDocument("$project", new BsonDocument("score", 0)),
        };
        using var cursor = await quotes.AggregateAsync<Quote>(pipeline, cancellationToken: cancellationToken);
        return await cursor.FirstOrDefaultAsync(cancellationToken);
    }
}
