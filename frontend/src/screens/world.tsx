import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { optionalWorldTemplate, worldDocumentOf } from '../api/worldContent'
import { usePlayer } from '../app/store'
import { useNav } from '../app/nav'
import { selectDraftOwner, setWorldDraft, worldEditSnapshot, type WorldDraft } from '../app/worldDraft'
import { Button, TopBar } from '../ui'
import { WorldCover } from '../ui/WorldCover'
import { worldArt } from '../app/worldArt'
import { AdvancedSetup, DescriptionSetup, WorldCreated } from './worldWizard'
import { register } from '.'
import { avatarPersonalization } from '../app/avatarPersonalization'

function WorldAboutScreen() {
  const nav = useNav()
  const { world } = usePlayer()
  const details = worldDocumentOf(world)
  const intro = details.summary.trim() && details.summary !== 'Твоя история' ? details.summary : details.description
  const coverId = optionalWorldTemplate(details)?.id
  const hasCover = !!(coverId && worldArt[coverId])
  const story = details.firstContext.trim()
  const rules = details.rules.filter(rule => !rule.locked && rule.text.trim())
  return <div className="screen no-tab">
    <TopBar onBack={nav.back} title="О мире" />
    <div className="pad world-details">
      <header className={hasCover ? 'world-about-hero has-cover' : 'world-about-hero'}>
        {hasCover && coverId && <WorldCover world={coverId} className="world-about-cover" priority />}
        <div className="world-about-copy">
          {!hasCover && <span className="world-about-emblem" aria-hidden="true">{details.emoji}</span>}
          <h1>{details.title}</h1>
          {intro.trim() && <p>{intro}</p>}
        </div>
      </header>
      {story && story !== intro.trim() && <section className="card world-about-story">
        <h2>С чего всё началось</h2><p>{story}</p>
      </section>}
      {rules.length > 0 && <details className="editor-extra">
        <summary>Правила мира</summary>
        <div className="world-rule-list">{rules.map((rule, index) => <p key={index}>{rule.text}</p>)}</div>
      </details>}
    </div>
  </div>
}

function EditExistingWorldScreen() {
  const nav = useNav()
  const { id: playerId, worldInstanceId, address, ageBand } = usePlayer()
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setState('loading')
    void api.ownedWorlds().then(worlds => {
      if (!active) return
      const world = worlds.find(item => item.id === worldInstanceId)
      if (!world) { setState('error'); return }
      const { id, subscribers: _subscribers, lock: _lock, ...definition } = world
      const draft: WorldDraft = {
        definition: { ...definition, templateId: null, rules: definition.rules.map(rule => ({ ...rule, locked: rule.text === 'Без тем 18+ и травли по внешности' })) },
        advanced: true, editingId: id, customEditing: !optionalWorldTemplate(world), address,
        group: ageBand === '14-17' ? '14-17' : '18+', ageBand, personalizeAvatar: avatarPersonalization(playerId),
      }
      selectDraftOwner(playerId)
      setWorldDraft({ ...draft, editingBaseline: worldEditSnapshot(draft) })
      setState('ready')
    }).catch(() => { if (active) setState('error') })
    return () => { active = false }
  }, [playerId, worldInstanceId, address, ageBand, attempt])

  if (state === 'ready') return <DescriptionSetup />
  return <div className="screen no-tab">
    <TopBar onBack={nav.back} title="Редактировать мир" />
    <div className="pad">{state === 'loading' ? <p role="status">Загружаем настройки…</p> : <>
      <p role="alert">Не получилось загрузить настройки мира.</p>
      <Button secondary onClick={() => setAttempt(value => value + 1)}>Попробовать снова</Button>
    </>}</div>
  </div>
}

register({
  '05-12_world_advanced': { component: AdvancedSetup, title: 'Редактирование мира' },
  '05-7b_own_world': { component: DescriptionSetup, title: 'Описание и правила мира' },
  '05-7d_world_created': { component: WorldCreated, title: 'Мир создан' },
  '05-11_world_rules': { component: WorldAboutScreen, title: 'О мире' },
  '05-13_world_edit': { component: EditExistingWorldScreen, title: 'Редактировать мир' },
})
