const prefix = 'reki:survey:v1:'
export const surveySources = ['post_result', 'conversation', 'profile'] as const
export type SurveySource = typeof surveySources[number]
const sources = new Map<string, SurveySource>()
const shown = new Set<string>()

function read(key: string) {
  try { return localStorage.getItem(prefix + key) } catch { return null }
}
function write(key: string, value: string) {
  try { localStorage.setItem(prefix + key, value) } catch { /* Optional device storage. */ }
}

export const isSurveyPreview = () => import.meta.env.DEV && new URLSearchParams(location.search).get('screen') === '03-5_stage' && new URLSearchParams(location.search).get('preview') === 'survey'

export function surveySourceForScreen(screen: string, previousScreen?: string): SurveySource | undefined {
  if (screen === '03-5_stage' && previousScreen && ['02-3_result', '02-4_flop', '02-5_viral'].includes(previousScreen)) return 'post_result'
  if (screen === '02-6_thread') return 'conversation'
  if (screen === '05-5_collection') return 'profile'
}

export function assignedSurveySource(playerId: string): SurveySource {
  const cached = sources.get(playerId)
  if (cached) return cached
  const saved = read(`source:${playerId}`)
  const source = surveySources.find(source => source === saved) ?? surveySources[Math.floor(Math.random() * surveySources.length)]
  sources.set(playerId, source)
  write(`source:${playerId}`, source)
  return source
}

export function showSurveyOnce(playerId: string) {
  if (shown.has(playerId) || read(`shown:${playerId}`) === '1') return false
  shown.add(playerId)
  write(`shown:${playerId}`, '1')
  return true
}
