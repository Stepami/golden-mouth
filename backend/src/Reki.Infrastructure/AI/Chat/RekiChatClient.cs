using Microsoft.Extensions.AI;

namespace Reki.Infrastructure.AI.Chat;

internal sealed class RekiChatClient(
    IChatClient inner,
    string modelId) : DelegatingChatClient(inner)
{
    /// <summary>
    /// Обёрткам нужны метаданные модели до вызова SelectClientAsync.
    /// </summary>
    private readonly ChatClientMetadata _metadata =
        new(defaultModelId: modelId);

    public override object? GetService(Type serviceType, object? serviceKey = null)
    {
        if (serviceKey is null && serviceType == typeof(ChatClientMetadata))
        {
            return _metadata;
        }

        return base.GetService(serviceType, serviceKey);
    }
}