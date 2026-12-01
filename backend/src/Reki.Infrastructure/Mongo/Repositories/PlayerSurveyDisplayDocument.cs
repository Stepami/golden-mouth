using MongoDB.Bson.Serialization.Attributes;
using Reki.Domain.Player;

namespace Reki.Infrastructure.Mongo.Repositories;

[BsonIgnoreExtraElements]
internal sealed class PlayerSurveyDisplayDocument
{
    public PlayerId Id { get; init; }

    public bool SurveyDisplayClaimed { get; init; }
}
