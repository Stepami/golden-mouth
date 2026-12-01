using System.Text.RegularExpressions;
using Kot.MongoDB.Migrations;
using MongoDB.Bson;
using MongoDB.Driver;
using MongoDB.Driver.Linq;
using Reki.Domain.Player;
using Reki.Domain.Worlds;
using Reki.Infrastructure.Mongo.Repositories;

namespace Reki.Infrastructure.Mongo.Migrations;

internal sealed class AddWorldReferences : RekiMigrationBase
{
    public override DatabaseVersion Version => new(2, 9, 1);

    public override async Task UpAsync(IMongoDatabase db, IClientSessionHandle session, CancellationToken cancellationToken)
    {
        var templates = db.GetCollection<World>(MongoCollections.WorldTemplates);
        var worlds = db.GetCollection<World>(MongoCollections.Worlds);
        var owner = PlayerId.Empty;
        var evening = WorldId.From("b3a1a522-0263-4796-a197-57a8731fc291");
        var houses = WorldId.From("8c02a7fb-3b55-4eb0-b957-1b4869ed9834");
        var hogwarts = WorldId.From("aec9494b-4118-4525-8458-e85d759c8dd9");

        (WorldId Id, string Reference)[] references =
        [
            (evening, "Фильм Сумерки 2008 года"),
            (houses, "Сериал HBO Игра Престолов"),
            (hogwarts, "Серия фильмов о Гарри Поттере с Дэниелом Рэдклиффом"),
        ];
        (WorldId Id, string StarId, string Reference)[] stars =
        [
            (evening, "eduard", "Эдвард Каллен"),
            (evening, "isabella", "Белла Свон"),
            (evening, "yakov", "Джейкоб Блек"),
            (houses, "diana", "Дейенерис Таргариен"),
            (houses, "james", "Джейме Ланнистер"),
            (houses, "jon", "Джон Сноу"),
        ];

        foreach (var (id, reference) in references)
        {
            var templateFilter = Builders<World>.Filter.Where(world => world.Id == id && world.Player.PlayerId == owner && world.TemplateId == null);
            var worldFilter = Builders<World>.Filter.Eq(world => world.TemplateId, id);
            var missingReference = Builders<World>.Filter.Eq(world => world.Reference, null);
            var update = Builders<World>.Update.Set(world => world.Reference, reference);
            await templates.UpdateManyAsync(session, templateFilter & missingReference, update, cancellationToken: cancellationToken);
            await worlds.UpdateManyAsync(session, worldFilter & missingReference, update, cancellationToken: cancellationToken);
        }

        foreach (var (id, starId, reference) in stars)
        {
            var star = StarId.From(starId);
            var matchingStar = Builders<World>.Filter.ElemMatch(world => world.Stars, item => item.Id == star && item.Reference == null);
            var templateFilter = Builders<World>.Filter.Where(world => world.Id == id && world.Player.PlayerId == owner && world.TemplateId == null) & matchingStar;
            var worldFilter = Builders<World>.Filter.Eq(world => world.TemplateId, id) & matchingStar;
            var update = Builders<World>.Update.Set(world => world.Stars.FirstMatchingElement().Reference, reference);
            await templates.UpdateManyAsync(session, templateFilter, update, cancellationToken: cancellationToken);
            await worlds.UpdateManyAsync(session, worldFilter, update, cancellationToken: cancellationToken);
        }

        var hogwartsTemplate = Builders<World>.Filter.Where(world => world.Id == hogwarts && world.Player.PlayerId == owner && world.TemplateId == null);
        var hogwartsWorlds = Builders<World>.Filter.Eq(world => world.TemplateId, hogwarts);
        PipelineDefinition<World, World> pipeline = new BsonDocument[]
        {
            new("$set", new BsonDocument("Stars", new BsonDocument("$map", new BsonDocument
            {
                { "input", "$Stars" },
                { "as", "star" },
                { "in", new BsonDocument("$mergeObjects", new BsonArray { "$$star", new BsonDocument("Reference", new BsonDocument("$ifNull", new BsonArray { "$$star.Reference", "$$star.Name" })) }) },
            }))),
        };
        var updateNames = Builders<World>.Update.Pipeline(pipeline);
        await templates.UpdateManyAsync(session, hogwartsTemplate, updateNames, cancellationToken: cancellationToken);
        await worlds.UpdateManyAsync(session, hogwartsWorlds, updateNames, cancellationToken: cancellationToken);

        var catalog = await templates.Find(session, Builders<World>.Filter.In(world => world.Id, references.Select(item => item.Id)))
            .Project(world => new { world.Id, world.Stars })
            .ToListAsync(cancellationToken);
        var filter = Builders<World>.Filter;
        var personas = catalog.SelectMany(template => template.Stars
            .Where(star => !string.IsNullOrWhiteSpace(star.Reference))
            .Select(star => (TemplateId: template.Id, Star: star)));
        foreach (var (templateId, star) in personas)
        {
            // withPersona records the original name in Description even if the player later changes their display name.
            var names = Regex.Escape(star.Name);
            if (templateId == hogwarts)
            {
                var previousName = star.Id.Value switch
                {
                    "gosha" => "Гоша Гончаров",
                    "georgina" => "Георгина Гречихина",
                    "roman" => "Роман Ласкин",
                    _ => null,
                };
                if (previousName is not null)
                {
                    names += "|" + Regex.Escape(previousName);
                }
            }

            var selectedPersona = filter.Eq(world => world.TemplateId, templateId)
                & filter.Eq(world => world.Player.Reference, null)
                & !filter.ElemMatch(world => world.Stars, item => item.Id == star.Id)
                & filter.Regex(world => world.Interface.Description, new BsonRegularExpression($@"\nПерсона игрока: (?:{names})\."));
            var updatePlayer = Builders<World>.Update.Set(world => world.Player.Reference, star.Reference);
            await worlds.UpdateManyAsync(session, selectedPersona, updatePlayer, cancellationToken: cancellationToken);
        }
    }
}
