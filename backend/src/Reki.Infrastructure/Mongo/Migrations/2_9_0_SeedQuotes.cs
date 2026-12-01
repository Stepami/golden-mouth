using System.Text.Json;
using Kot.MongoDB.Migrations;
using Microsoft.Extensions.AI;
using MongoDB.Bson;
using MongoDB.Driver;
using Reki.Domain.Worlds;
using Reki.Infrastructure.Mongo.Repositories;

namespace Reki.Infrastructure.Mongo.Migrations;

internal sealed class SeedQuotes(IEmbeddingGenerator<string, Embedding<float>> embeddingGenerator) : RekiMigrationBase
{
    private const string IndexName = "ix_quotes_embedding";

    public override DatabaseVersion Version => new(2, 9, 0);

    public override async Task UpAsync(IMongoDatabase db, IClientSessionHandle session, CancellationToken cancellationToken)
    {
        var quotes = db.GetCollection<BsonDocument>(MongoCollections.Quotes);
        using var collections = await db.ListCollectionNamesAsync(cancellationToken: cancellationToken);
        if (!(await collections.ToListAsync(cancellationToken)).Contains(MongoCollections.Quotes, StringComparer.Ordinal))
        {
            await db.CreateCollectionAsync(MongoCollections.Quotes, cancellationToken: cancellationToken);
        }

        using var indexes = await quotes.SearchIndexes.ListAsync(cancellationToken: cancellationToken);
        if (!(await indexes.ToListAsync(cancellationToken)).Any(index => index["name"] == IndexName))
        {
            var index = new CreateVectorSearchIndexModel<BsonDocument>(
                "_embedding",
                IndexName,
                VectorSimilarity.Cosine,
                312,
                new StringFieldDefinition<BsonDocument>(nameof(Quote.WorldId)),
                new StringFieldDefinition<BsonDocument>(nameof(Quote.StarId)));
            await quotes.SearchIndexes.CreateOneAsync(index, cancellationToken);
        }

        using var stream = typeof(SeedQuotes).Assembly.GetManifestResourceStream("Reki.Infrastructure.Mongo.Migrations.world-quotes.json")
            ?? throw new InvalidOperationException("Missing quote seed resource.");
        using var data = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
        var number = 0;
        foreach (var item in data.RootElement.EnumerateArray())
        {
            // The resource order fixes seed IDs so an interrupted migration can resume.
            number++;
            var id = QuoteId.From(Guid.Parse($"29000000-0000-0000-0000-{number:x12}"));
            var filter = new BsonDocument("_id", new BsonBinaryData(id.Value, GuidRepresentation.Standard));
            if (await quotes.Find(filter).AnyAsync(cancellationToken))
            {
                continue;
            }

            var quote = new Quote(
                id,
                StarId.From((item.GetProperty("starId").GetString() ?? throw new InvalidOperationException("Missing quote star ID."))[5..]),
                WorldId.From(item.GetProperty("worldId").GetString() ?? throw new InvalidOperationException("Missing quote world ID.")),
                item.GetProperty("content").GetString() ?? throw new InvalidOperationException("Missing quote content."));
            var embedding = await embeddingGenerator.GenerateVectorAsync(quote.Content, cancellationToken: cancellationToken);
            var document = quote.ToBsonDocument();
            document["_embedding"] = new BsonArray(embedding.ToArray());
            await quotes.InsertOneAsync(document, cancellationToken: cancellationToken);
        }
    }
}
