export const isSurveyPreview = () => import.meta.env.DEV && new URLSearchParams(location.search).get('screen') === '03-5_stage' && new URLSearchParams(location.search).get('preview') === 'survey'
