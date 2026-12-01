using System.ClientModel;
using System.ClientModel.Primitives;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Options;
using OpenAI;

namespace Reki.Infrastructure.AI.Chat;

internal sealed class RekiChatClientFactory(
    IOptions<LlmOptions> options,
    LlmSpendPolicy costPolicy)
{
    public IChatClient Create()
    {
        var clients = options.Value.Items
            .SelectMany(item =>
            {
                var openAiClient = new OpenAIClient(
                    new ApiKeyCredential(item.ApiKey),
                    CreateClientOptions(item.BaseUrl, costPolicy));
                return item.Models
                    .Select(modelId =>
                    {
                        var chatClient = openAiClient.GetChatClient(modelId).AsIChatClient();
                        return new RekiChatClient(chatClient, modelId);
                    });
            });
        return new OrderedFailoverChatClient([.. clients]);
    }

    private static OpenAIClientOptions CreateClientOptions(string baseUrl, LlmSpendPolicy costPolicy)
    {
        var clientOptions = new OpenAIClientOptions
        {
            ClientLoggingOptions = new ClientLoggingOptions { EnableLogging = false },
            Endpoint = new Uri(baseUrl),
            NetworkTimeout = TimeSpan.FromMinutes(1),
            RetryPolicy = new ClientRetryPolicy(),
        };

        // Per-call runs outside retries and records the final non-streaming response.
        clientOptions.AddPolicy(costPolicy, PipelinePosition.PerCall);
        return clientOptions;
    }
}