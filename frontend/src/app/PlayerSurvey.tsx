import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Sheet } from '../ui'
import { tap } from './analytics'
import { assignedSurveySource, claimSurveyDisplay, surveySourceForScreen, surveySources, type SurveySource } from './survey'
import './playerSurvey.css'

type CloseReason = 'button' | 'backdrop' | 'escape' | 'back'

export function usePlayerSurvey(playerId: string | undefined, screen: { id: string }, active: boolean) {
  const [opened, setOpened] = useState<{ playerId: string; screen: { id: string }; source: SurveySource }>()
  const navigation = useRef<{ playerId?: string; screen: typeof screen; from?: string }>({ playerId, screen })
  const open = active && !!playerId && opened?.playerId === playerId && opened.screen === screen
  useEffect(() => {
    const previous = navigation.current
    if (previous.screen !== screen || previous.playerId !== playerId) {
      navigation.current = { playerId, screen, from: previous.playerId === playerId ? previous.screen.id : undefined }
    }
    setOpened(current => active && current && current.playerId === playerId && current.screen === screen ? current : undefined)
    if (!active || !playerId) return
    const source = assignedSurveySource(playerId)
    if (surveySourceForScreen(screen.id, navigation.current.from) !== source) return
    let cancelled = false
    let requesting = false
    const show = () => {
      if (requesting || document.querySelector('.sheet-bg, [role="dialog"]')) return
      requesting = true
      void claimSurveyDisplay(playerId).then(granted => {
        if (cancelled || !granted || document.querySelector('.sheet-bg, [role="dialog"]')) return
        setOpened({ playerId, screen, source })
        tap('survey_shown', { source })
      }).finally(() => { requesting = false })
    }
    show()
    const observer = new MutationObserver(show)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => { cancelled = true; observer.disconnect() }
  }, [active, playerId, screen])
  const close = useCallback((kind: CloseReason = 'back') => {
    setOpened(undefined)
    if (opened) tap('survey_closed', { source: opened.source, kind })
  }, [opened])
  return { open, source: opened?.source, close }
}

export function PlayerSurvey({ source, preview = false, onClose }: { source: SurveySource; preview?: boolean; onClose: (reason: CloseReason) => void }) {
  const dialog = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')!
    const previousInert = root.inert
    const previousOverflow = document.body.style.overflow
    root.inert = true
    document.body.style.overflow = 'hidden'
    close.current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose('escape')
      if (event.key === 'Tab' && event.shiftKey && document.activeElement === close.current) {
        event.preventDefault()
        dialog.current?.querySelector('iframe')?.focus()
      }
    }
    window.addEventListener('keydown', keydown)
    return () => {
      window.removeEventListener('keydown', keydown)
      document.body.style.overflow = previousOverflow
      root.inert = previousInert
      if (previous?.isConnected) previous.focus()
    }
  }, [onClose])
  return createPortal(<Sheet onClose={() => onClose('backdrop')}>
    <div ref={dialog} className="player-survey" role="dialog" aria-modal="true" aria-labelledby="player-survey-title">
      <header className="player-survey-header">
        <h2 id="player-survey-title">Как тебе «Реки»?</h2>
        <button ref={close} type="button" className="player-survey-close" aria-label="Закрыть опрос" onClick={() => onClose('button')}>×</button>
      </header>
      <iframe title="Опрос об игре «Реки» — Яндекс Формы" src={`https://forms.yandex.ru/u/6b0e6fda95add5780de9fe9a?iframe=1&survey_source=${preview ? 'preview_' : ''}${source}`} name="ya-form-6b0e6fda95add5780de9fe9a" referrerPolicy="no-referrer" />
      <span tabIndex={0} onFocus={() => close.current?.focus()} />
    </div>
  </Sheet>, document.body)
}

export function SurveyPreview() {
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<SurveySource>('post_result')
  const close = useCallback(() => setOpen(false), [])
  return <div className="app"><div className="screen pad">
    <p className="small muted">DEV · предпросмотр опроса</p>
    <h1>Проверка опроса</h1>
    <p>Проверка формы. Игровые данные и отметки показа не меняются.</p>
    <fieldset>
      <legend>Точка показа</legend>
      {surveySources.map(value => <label key={value} style={{ display: 'block', padding: '8px 0' }}>
        <input type="radio" name="survey-source" value={value} checked={source === value} onChange={() => setSource(value)} /> {value}
      </label>)}
    </fieldset>
    <button className="btn" onClick={() => setOpen(true)}>Открыть опрос</button>
    {open && <PlayerSurvey source={source} preview onClose={close} />}
  </div></div>
}
