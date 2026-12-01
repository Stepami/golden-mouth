import { useSyncExternalStore } from 'react'

const prefix = 'reki:survey:v1:'
const sessions = new Map<string, number>()
const pending = new Set<string>()
const shown = new Set<string>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(listener => listener())
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

function read(key: string) {
  try { return localStorage.getItem(prefix + key) } catch { return null }
}
function write(key: string, value: string) {
  try { localStorage.setItem(prefix + key, value) } catch { /* Optional device storage. */ }
}

export const isSurveyPreview = () => import.meta.env.DEV && new URLSearchParams(location.search).get('screen') === '03-5_stage' && new URLSearchParams(location.search).get('preview') === 'survey'

export function startSurveySession(playerId: string) {
  // An app opening/page reload counts once, including under React StrictMode.
  if (sessions.has(playerId) || isSurveyPreview()) return
  const count = read(`sessions:${playerId}`) ? 2 : 1
  sessions.set(playerId, count)
  write(`sessions:${playerId}`, String(count))
  notify()
}

export function surveyActionSaved(playerId: string) {
  if (isSurveyPreview() || (sessions.get(playerId) ?? 0) < 2) return
  pending.add(playerId)
  notify()
}

function ready(playerId?: string) {
  return !!playerId && pending.has(playerId) && !shown.has(playerId) && read(`shown:${playerId}`) !== '1'
}
export function useSurveyReady(playerId?: string) {
  return useSyncExternalStore(subscribe, () => ready(playerId))
}

export function showSurveyOnce(playerId: string) {
  if (!ready(playerId)) return false
  shown.add(playerId)
  pending.delete(playerId)
  write(`shown:${playerId}`, '1')
  notify()
  return true
}
