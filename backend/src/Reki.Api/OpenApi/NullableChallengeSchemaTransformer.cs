using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;
using Reki.Application.Posts.Responses;
using Reki.Application.Social.Responses.Challenge;

namespace Reki.Api.OpenApi;

internal sealed class NullableChallengeSchemaTransformer : IOpenApiSchemaTransformer
{
    public Task TransformAsync(
        OpenApiSchema schema,
        OpenApiSchemaTransformerContext context,
        CancellationToken cancellationToken)
    {
        // Mark named schemas nullable so NSwag reuses the response DTOs.
        if (context.JsonTypeInfo.Type == typeof(ChallengeResponse) || context.JsonTypeInfo.Type == typeof(QuoteResponse))
        {
            schema.Type |= JsonSchemaType.Null;
        }

        return Task.CompletedTask;
    }
}
