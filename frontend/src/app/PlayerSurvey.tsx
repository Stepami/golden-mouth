import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Sheet } from '../ui'
import { tap } from './analytics'
import { showSurveyOnce } from './survey'
import './playerSurvey.css'

type CloseReason = 'button' | 'backdrop' | 'escape' | 'back'

export function usePlayerSurvey(playerId: string | undefined, screen: { id: string }, active: boolean) {
  const [opened, setOpened] = useState<{ playerId: string; screen: { id: string } }>()
  const open = active && !!playerId && opened?.playerId === playerId && opened.screen === screen
  useEffect(() => {
    setOpened(current => active && current && current.playerId === playerId && current.screen === screen ? current : undefined)
    if (!active || !playerId || screen.id !== '03-5_stage') return
    const show = () => {
      if (document.querySelector('.sheet-bg, [role="dialog"]') || !showSurveyOnce(playerId)) return
      setOpened({ playerId, screen })
      tap('survey_shown', { source: 'app' })
    }
    show()
    const observer = new MutationObserver(show)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [active, playerId, screen])
  const close = useCallback((kind: CloseReason = 'back') => {
    setOpened(undefined)
    if (opened) tap('survey_closed', { source: 'app', kind })
  }, [opened])
  return { open, close }
}

export function PlayerSurvey({ preview = false, onClose }: { preview?: boolean; onClose: (reason: CloseReason) => void }) {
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
      <iframe title="Опрос об игре «Реки» — Яндекс Формы" src={`https://forms.yandex.ru/u/6b0e6fda95add5780de9fe9a?iframe=1&survey_source=${preview ? 'preview_app' : 'app'}`} name="ya-form-6b0e6fda95add5780de9fe9a" referrerPolicy="no-referrer" />
      <span tabIndex={0} onFocus={() => close.current?.focus()} />
    </div>
  </Sheet>, document.body)
}

export function SurveyPreview() {
  const [open, setOpen] = useState(true)
  const close = useCallback(() => setOpen(false), [])
  return <div className="app"><div className="screen pad">
    <p className="small muted">DEV · предпросмотр опроса</p>
    <h1>Проверка опроса</h1>
    <p>Проверка формы. Игровые данные и отметки показа не меняются.</p>
    {!open && <button className="btn" onClick={() => setOpen(true)}>Открыть опрос</button>}
    {open && <PlayerSurvey preview onClose={close} />}
  </div></div>
}
