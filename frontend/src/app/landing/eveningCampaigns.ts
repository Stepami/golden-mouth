import type { WorldDefinition } from '../../api/types'
import type { EveningCampaign } from './experiment'

export const eveningCampaigns = {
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
    firstReaction: 'Камеру я уже убрала. А тебя чуть не поцеловала ещё на лестнице. Теперь спросишь? 🔥',
    otherReaction: { starId: 'yakov', text: 'Стоп. Изабелла, ты поэтому просила меня унести камеру пораньше? 👀' },
    replyIdea: 'Тогда спрашиваю: можно тебя поцеловать?',
    followup: 'Можно. На лестнице я ждала, что ты спросишь.',
  },
} as const

export const afterHoursCover = {
  cover: '/landing/isabella-after-hours-960.jpg',
  smallCover: '/landing/isabella-after-hours-480.jpg',
  focus: 'center 28%',
}

export const eveningLera: WorldDefinition['stars'][number] = {
  id: 'lera', name: 'Лера', role: 'Участница фотоклуба', avatarSeed: 'lera.fotoclub', trait: 6,
  about: 'Соперничает с Изабеллой за внимание фотоклуба, замечает детали в роликах и язвит, когда чувствует себя на втором плане.',
  voice: 'Говорит коротко, с колкостью. Не сводит каждый разговор к Эдуарду.',
}

export function withEveningCampaign(world: WorldDefinition, campaign: EveningCampaign): WorldDefinition {
  const story = eveningCampaigns[campaign]
  return {
    ...world, firstContext: story.setup, firstPrompt: story.replyIdea,
    stars: campaign === 'evening-off-camera' && !world.stars.some(star => star.id === eveningLera.id)
      ? [...world.stars, eveningLera] : world.stars,
  }
}
