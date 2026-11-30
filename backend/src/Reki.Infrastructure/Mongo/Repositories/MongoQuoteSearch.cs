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
    public async ValueTask<string?> FindAsync(WorldId templateId, StarId starId, string content, CancellationToken cancellationToken)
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
                { "Content", 1 },
                { "score", new BsonDocument("$meta", "vectorSearchScore") },
            }),
            new BsonDocument("$match", new BsonDocument("score", new BsonDocument("$gte", 0.825))),
        };
        using var cursor = await database.GetCollection<BsonDocument>(MongoCollections.Quotes)
            .AggregateAsync<BsonDocument>(pipeline, cancellationToken: cancellationToken);
        var result = await cursor.FirstOrDefaultAsync(cancellationToken);
        return result?["Content"].AsString;
    }
}
