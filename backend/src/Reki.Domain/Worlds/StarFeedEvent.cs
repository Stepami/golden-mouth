using Vogen;

namespace Reki.Domain.Worlds;

[ValueObject<StarFeedEventType>(comparison: ComparisonGeneration.Omit)]
public readonly partial struct StarFeedEvent
{
    public string GetInstruction() => Value switch
    {
        StarFeedEventType.FeedOpened => "Напиши в свой канал, что ты сейчас заметил или собираешься сделать.",
        StarFeedEventType.PostPublished => "Что ты сделаешь или заметишь после этой публикации? Напиши об этом отдельный пост в свой канал.",
        StarFeedEventType.CommentPublished => "Выбери конкретную деталь из комментария игрока. Назови её и напиши, что сделаешь или что из неё следует. Если на это уже ответили, развей тему дальше. Пост должен быть понятен и тем, кто не читал ветку.",
        _ => string.Empty,
    };

    // Vogen 8 does not generate this IConvertible member for enum-backed values.
    public string ToString(IFormatProvider? provider) => ToString();

    private static Validation Validate(StarFeedEventType value) =>
        Enum.IsDefined(value) ? Validation.Ok : Validation.Invalid("Unknown feed event.");
}
