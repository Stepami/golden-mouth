using System.Text.Json.Serialization;
using Reki.Domain.Posts;

namespace Reki.Application.Posts.Responses.PostResult;

public sealed record PostResultResponse(
    PostId PostId,
    long Delta,
    string Headline,
    IReadOnlyList<WhyResponse> Whys,
    IReadOnlyList<RibbonResponse> Ribbons,
    BestCommentResponse? BestComment,
    PostViralityStatus Virality,
    long Views,
    BoosterEffectResponse? BoosterEffect = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] BoosterOfferResponse? BoosterOffer = null);

