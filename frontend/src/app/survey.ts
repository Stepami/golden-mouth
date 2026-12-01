const prefix = 'reki:survey:v1:shown:'
const shown = new Set<string>()

export const isSurveyPreview = () => import.meta.env.DEV && new URLSearchParams(location.search).get('screen') === '03-5_stage' && new URLSearchParams(location.search).get('preview') === 'survey'

export function showSurveyOnce(playerId: string): boolean {
  if (shown.has(playerId)) return false
  try { if (localStorage.getItem(prefix + playerId) === '1') return false } catch { /* Memory fallback for this page. */ }
  shown.add(playerId)
  try { localStorage.setItem(prefix + playerId, '1') } catch { /* Memory fallback for this page. */ }
  return true
}
