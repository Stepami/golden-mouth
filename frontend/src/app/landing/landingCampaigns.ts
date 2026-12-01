import type { WorldDefinition } from '../../api/types'
import type { LandingCampaign } from './experiment'

export const landingCampaigns = {
  'evening-dinner': {
    playerId: 'isabella', speakerId: 'eduard', cta: 'Ответить за Изабеллу', postLabel: 'Твой пост за Изабеллу',
    title: 'Он попросил реванш. За ужином.',
    setup: 'Ты выиграла фотоконкурс. Эдуард оставил комментарий под твоим снимком.',
    challenge: 'Первое место заслужила. Реванш за ужином?',
    firstPost: 'Эдуард, это реванш или свидание? А то я по-разному одеваюсь.',
    firstReaction: 'Свидание. Реванш подождёт.',
    otherReaction: { starId: 'yakov', text: 'Это тот столик, который ты забронировал ещё до результатов? 👀' },
    replyIdea: 'Остальное расскажешь за ужином.',
    followup: 'Договорились. Напишу, где встретимся.',
  },
  'evening-off-camera': {
    playerId: 'isabella', speakerId: 'eduard', cta: 'Ответить за Изабеллу', postLabel: 'Твой пост за Изабеллу',
    title: 'Камера выключилась. Почему ты не отпустил мою руку?',
    setup: 'Изабелла выложила отрывок со съёмки. Один комментарий Эдуарда изменил его смысл.',
    challenge: '«Всё по сценарию»? Почти всё.',
    firstPost: 'Скажи при всех, Эдуард. Почему ты не отпустил мою руку, когда Яков уже крикнул «Снято»?',
    firstReaction: 'Потому что хотел тебя поцеловать. И всё ещё хочу.',
    otherReaction: {
      starId: 'lera',
      text: 'Изабелла, ты этот дубль специально выложила. Без Эдуарда кто бы тебя вообще заметил?',
      response: '«Почти всё» написал я, Лера. Не надо отвечать за меня.',
    },
    replyIdea: 'Эдуард, тогда спроси, хочу ли я. Без камеры.',
    followup: 'Хочу спросить тебя лично. Увидимся после съёмки?',
  },
  'evening-after-hours': {
    playerId: 'eduard', speakerId: 'isabella', cta: 'Ответить за Калинина', postLabel: 'Твой пост за Калинина',
    title: 'Она сказала: «Остальные могут идти»',
    setup: 'Съёмка закончилась. Изабелла оставила под твоим постом комментарий и попросила тебя задержаться.',
    challenge: 'Остальные могут идти. А ты, Калинин, останься ещё на минуту 😉',
    firstPost: 'Изабелла, ты хочешь ещё один кадр или просто повод остаться со мной наедине?',
    firstReaction: 'Кадр уже есть. Я просто хотела побыть с тобой. Вдвоём.',
    otherReaction: { starId: 'yakov', text: 'А я-то думал, Калинин правда куртку ищет 👀' },
    replyIdea: 'Тогда я остаюсь. Ты ещё в студии?',
    followup: 'Да. Жду у двери.',
  },
  'hogwarts-five-minutes': {
    playerId: 'gosha', speakerId: 'georgina', cta: 'Ответить за Гарри', postLabel: 'Твой пост за Гарри',
    title: 'В темноте было проще',
    setup: 'Вчера в тёмной башне Гермиона взяла Гарри под руку. Сегодня свет починили, а она снова пишет под его постом.',
    challenge: 'Ты ещё пойдёшь в башню? Я бы сходила с тобой.',
    firstPost: 'Гермиона, ты всех в темноте берёшь под руку или только меня? Свет, кстати, уже починили.',
    firstReaction: 'Только тебя. И свет можешь оставить включённым.',
    otherReaction: { starId: 'roman', text: 'Свет, кстати, починил я. Спасибо, что заметили.' },
    replyIdea: 'Тогда встречаемся у лестницы. Я подожду.',
    followup: 'Иду. Только не убегай вперёд.',
  },
  'hogwarts-after-council': {
    playerId: 'georgina', speakerId: 'gosha', cta: 'Ответить за Гермиону', postLabel: 'Твой пост за Гермиону',
    title: 'Он оставил тебе свой шарф',
    setup: 'После совета Гермиона нашла шарф Гарри на своём стуле и выложила фото. Он ответил первым.',
    challenge: 'Оставь пока у себя. В коридоре опять холодно.',
    firstPost: 'Ты за ним вернёшься или мне теперь специально приходить в нём на совет?',
    firstReaction: 'Приходи в нём. И сядь рядом, как вчера.',
    otherReaction: { starId: 'roman', text: 'Гарри, а второй шарф ты тогда зачем принёс?' },
    replyIdea: 'Ладно. Займи мне место.',
    followup: 'Уже занял.',
  },
} as const

export const afterHoursCover = {
  cover: '/landing/isabella-after-hours-960.jpg',
  smallCover: '/landing/isabella-after-hours-480.jpg',
  focus: 'center 28%',
}

export const eveningLera: WorldDefinition['stars'][number] = {
  id: 'lera', name: 'Лера', role: 'Участница фотоклуба', avatarSeed: 'lera.fotoclub', trait: 6, reference: null, channelSubscribers: null,
  about: 'Соперничает с Изабеллой за внимание фотоклуба, замечает детали в роликах и язвит, когда чувствует себя на втором плане.',
  voice: 'Говорит коротко, с колкостью. Не сводит каждый разговор к Эдуарду.',
}

export function withLandingCampaign(world: WorldDefinition, campaign: LandingCampaign): WorldDefinition {
  const story = landingCampaigns[campaign]
  return {
    ...world, firstContext: story.setup, firstPrompt: story.replyIdea,
    stars: campaign === 'evening-off-camera' && !world.stars.some(star => star.id === eveningLera.id)
      ? [...world.stars, eveningLera] : world.stars,
  }
}
