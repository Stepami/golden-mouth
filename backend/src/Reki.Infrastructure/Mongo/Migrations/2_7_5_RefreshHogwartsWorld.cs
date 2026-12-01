using Kot.MongoDB.Migrations;
using MongoDB.Driver;
using Reki.Domain.Player;
using Reki.Domain.Worlds;
using Reki.Infrastructure.Mongo.Repositories;

namespace Reki.Infrastructure.Mongo.Migrations;

internal sealed class RefreshHogwartsWorld : RekiMigrationBase
{
    public override DatabaseVersion Version => new(2, 7, 5);

    public override async Task UpAsync(IMongoDatabase db, IClientSessionHandle session, CancellationToken cancellationToken)
    {
        var templateId = WorldId.From("aec9494b-4118-4525-8458-e85d759c8dd9");
        var owner = PlayerId.From(Guid.Empty);
        var filter = Builders<World>.Filter.Where(world => world.Id == templateId && world.Player.PlayerId == owner && world.TemplateId == null && !world.IsArchived);
        var templates = db.GetCollection<World>(MongoCollections.WorldTemplates);
        var world = await templates.Find(session, filter).FirstOrDefaultAsync(cancellationToken);
        if (world is null)
        {
            return;
        }

        var cast = CreateCast();
        var stars = world.Stars.Select(star =>
        {
            var content = cast.FirstOrDefault(item => item.Id == star.Id);
            return content is null ? star : star with { Name = content.Name, Role = content.Role, About = content.About, Voice = content.Voice };
        }).ToList();
        stars.AddRange(cast.Where(item => stars.All(star => star.Id != item.Id)));
        var updated = new World(
            id: world.Id,
            @interface: world.Interface with
            {
                Title = "Спасти Хогвартс",
                Emoji = "🏰",
                Summary = "Школа обанкротилась. Вернуть обучение или открыть отель?",
                Description = "Хогвартс обанкротился. События фильмов — прошлое этих героев. Гарри хочет вновь открыть школу и повторить свой прежний триумф спасителя. Гермиона — добиться устойчивой, этичной школы, учитывающей разные культуры. Рон — защитить интересы бедных и доступность обучения. Драко — закрыть школу и превратить замок в прибыльный бизнес. Свой герой сначала соглашается с обеими сторонами, затем замечает их скрытые мотивы и находит собственную позицию. Решает совет попечителей; пока ни один проект не принят и финансирование не подтверждено.",
                Where = "Хогвартсе",
                FirstContext = "Хогвартс закрыт. Гарри хочет снова открыть школу, Гермиона — учесть разные культуры, Рон — защитить доступность обучения. Драко предлагает превратить замок в отель. Совет пока не одобрил ни один проект.",
                FirstPrompt = "Что ты предложишь для будущего Хогвартса?",
                AvatarStyle = "notionists",
            },
            player: new WorldPlayer(
                playerId: world.Player.PlayerId,
                voice: world.Player.Voice,
                drama: world.Player.Drama,
                name: world.Player.Name,
                role: "Участник спора о будущем Хогвартса",
                avatar: world.Player.Avatar,
                reference: world.Player.Reference,
                subscribers: world.Player.Subscribers,
                achievements: world.Player.Achievements),
            templateId: world.TemplateId,
            difficulty: world.Difficulty,
            isArchived: world.IsArchived,
            roles: ["Участник спора о будущем Хогвартса", "Выпускник Хогвартса", "Сторонник школьного проекта", "Сторонник коммерческого проекта"],
            voices: ["прямо и с аргументами", "с иронией и неудобными вопросами", "внимательно к чужим интересам"],
            postIdeas: [
                "Что должно стать с Хогвартсом: школой или отелем? Объясни свою позицию.",
                "Чьи интересы выбранный проект учитывает, а кому придётся уступить?",
                "Какое обещание о будущем замка ты можешь дать лично, не отвечая за остальных?",
            ],
            demoPosts: [
                "Совет рассматривает возвращение школы и коммерческое использование замка. Пока не одобрен ни один вариант. Проекты можно поддержать или оспорить по существу.",
                "Хогвартс закрыт. Гарри хочет снова открыть школу, а Драко предлагает превратить замок в отель.",
                "В ленте Гарри обещает вернуть школу, а Драко пересказывает предложение Люциуса о бизнесе. Оба звучат так, будто ответ очевиден.",
            ],
            rules: [
                new WorldRule("История «Спасти Хогвартс» — о будущем закрытого замка. Приключения первого курса остались в прошлом героев; сейчас они взрослые. Специально подчёркивать возраст в репликах не нужно.", false),
                new WorldRule("Хогвартс обанкротился. За его будущее спорят школьное и коммерческое направления. Решает совет попечителей; Драко не представляет весь совет. Пока ни один проект не принят и финансирование не подтверждено.", false),
                new WorldRule("Стартовое сообщение совета пересказывает Гермиона; если эту роль выбрал игрок — Рон. Герои различают публичные сведения, собственные мотивы и то, что им ещё не сообщали.", false),
                new WorldRule("Гарри хочет снова стать спасителем школы; его конфликт — собственная заслуга и самостоятельный вклад других. Доступность обучения для бедных прежде всего определяет линию Рона. Гермиона учитывает разные культуры и цену решения для тех, кому оно мешает. Драко защищает коммерческий проект и свою независимость, а не обязан примириться с троицей.", false),
                new WorldRule("Люциус и совет действуют за сценой. У них нет отдельных каналов, прямых ответов игроку или подписки. Их предложения пересказывают доступные герои; совет не является единой марионеткой Люциуса.", false),
                new WorldRule("Игрок действует постами и комментариями. Предложение, обещание участника и состоявшийся результат — разные события. Условное предложение не означает поступления средств. Деньги, чужое согласие, открытие школы или работающий отель не возникают от одного заявления игрока.", false),
                new WorldRule("Выбранного игроком героя не дублируем среди собеседников. Свой герой движется от согласия со всеми к самостоятельной позиции и решающей помощи Драко; мастерская не является его целью. Это авторская дуга, а не уже случившееся событие: герои не знают будущих решений игрока.", false),
                new WorldRule("Если выбран свой персонаж, его цель — повлиять на решение совета: сохранить школу или открыть отель. В начале он слышит убедительные доводы с обеих сторон и учится отделять обещания от подтверждённых фактов.", false),
                new WorldRule("Без тем 18+ и травли по внешности", true),
            ],
            stars: stars,
            version: world.Version,
            reference: world.Reference);
        await templates.ReplaceOneAsync(session, filter, updated, cancellationToken: cancellationToken);
    }

    private static IReadOnlyList<WorldStar> CreateCast() =>
    [
        new WorldStar(StarId.From("gosha"), "Гарри Поттер", "За возвращение школы", StarTrait.Boldness, "Гарри хочет снова открыть Хогвартс. Он привык быть спасителем и рассчитывает на своё имя. Теперь ему нужно договориться с друзьями и разделить с ними заслугу.", "Энергично, с сильной публичной позицией и личными обязательствами. Не обещает за других.", "gosh", null),
        new WorldStar(StarId.From("georgina"), "Гермиона Грейнджер", "За устойчивую и этичную школу", StarTrait.Attention, "Гермиона хочет, чтобы в школе могли учиться дети из разных культур. Она продумывает условия обучения и спорит с Гарри, который торопится открыть школу.", "Предметно и точно: называет конкретный барьер, условия решения и его цену.", "__curly_wit_", null),
        new WorldStar(StarId.From("roman"), "Рон Уизли", "За доступность обучения", StarTrait.Support, "Рон хочет, чтобы в Хогвартсе могли учиться небогатые дети. Поэтому спрашивает не только о плате за уроки, но и об остальных расходах семьи.", "Прямо, эмоционально и с напором. Защищает конкретные интересы тех, кому трудно учиться.", "roman", null),
        new WorldStar(StarId.From("draco"), "Драко Малфой", "За коммерческий проект замка", StarTrait.IronyAndCalculation, "Драко хочет открыть в замке отель. Отец предлагает деньги в обмен на контроль над проектом. Гарри, Гермиона и Рон выступают против. Драко спорит с ними и пытается доказать, что может вести дело сам.", "Расчётливо и колко. Защищает выгоду и управление проектом, отделяет обвинения от доказательств.", "dracom", null),
    ];
}
