using MongoDB.Bson.Serialization.Attributes;
using Reki.Application.Player;
using Reki.Domain.Player;

namespace Reki.Infrastructure.Mongo.Repositories;

[BsonIgnoreExtraElements]
internal sealed class PlayerFavoriteSurveyDocument
{
    public PlayerId Id { get; init; }

    public FavoriteSurveyDecision? FavoriteSurvey { get; init; }
}
