import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { NavContext, TABS, type Nav, type ScreenId } from './app/nav'
import { StoreProvider, useStore } from './app/store'
import { SCREENS, TAB_OF } from './screens'
import { screenView, tap, trackInviteAction, trackLanding, trackLandingAuth } from './app/analytics'
import { setScreen } from './app/log'
import { TelegramLaunch } from './app/TelegramLaunch'
import { syncBackButton } from './telegram'
import { api } from './api/client'
import { canResumeAuth, clearPendingLogin, hasAccess, hasInitData, hasPendingLogin, loginMiniApp, loginVk, loginWidget, loginYandex, needsRegistration, pendingAuthProvider, startAuth, subscribeAuth, type AuthProvider } from './api/auth'
import { AuthProviders } from './app/AuthProviders'
import { WorldUnlockCelebration } from './app/WorldUnlockCelebration'
import { PlayerSurvey, SurveyPreview, usePlayerSurvey } from './app/PlayerSurvey'
import { isSurveyPreview } from './app/survey'
import { runtimeConfig } from './app/runtimeConfig'
import { AvatarWorld, AvatarPeople } from './ui/avatar'
import { DailyTaskNotice } from './ui/DailyTaskResult'
import { InviteShareButton } from './ui/InviteShareButton'
import { useAvatarPersonalization } from './app/avatarPersonalization'
import { GameOnboarding, isGameOnboardingPreview } from './app/GameOnboarding'
import { beginGameOnboarding, gameOnboardingActive, useGameOnboarding, restartGameOnboardingPreview, isNextStoryPreview } from './app/GameOnboardingState'
import type { WorldId } from './api/types'

import { GuestImport } from './app/landing/GuestImport'
import { Landing, landingWorldForVariant } from './app/landing/Landing'
import { GuestOnboarding, readGuestWorld, clearGuestDemo } from './app/landing/GuestOnboarding'
import { acceptedRegistrationConsent, clearGuestHandoff, readGuestHandoff, saveGuestHandoff, setRegistrationConsent } from './app/landing/guestHandoff'
import { assignLanding, beginLandingAuth, clearLandingWorld, completeLandingAuth, landingAuthPending, landingEntryPending, isLandingPreview, pendingLandingWorld, requestedVariant, landingCampaign } from './app/landing/experiment'

type Entry = { id: ScreenId; params: Record<string, unknown> }

/** ?screen=<код> открывает любой экран сразу (сравнение с docs/screens), ?gallery показывает список. */
function startEntry(): Entry {
  if (!hasExplicitStart()) return { id: '01-1_invite', params: {} }
  const q = new URLSearchParams(location.search)
  const s = q.get('screen')
  if (q.has('gallery')) return { id: 'gallery', params: {} }
  if (s && SCREENS[s]) return { id: s, params: q.has('world') ? { world: q.get('world') } : {} }
  return { id: '01-1_invite', params: {} }
}

function hasExplicitStart(): boolean {
  const q = new URLSearchParams(location.search)
  return !!import.meta.env.DEV && (q.has('screen') || q.has('gallery'))
}

function Shell({ signup, onCancelSignup }: { signup: boolean; onCancelSignup?: () => void }) {
  const [stack, setStack] = useState<Entry[]>(() => [startEntry()])
  const top = stack[stack.length - 1]
  const { player, playerState, setPlayer, unlockCelebration } = useStore()
  const onboarding = useGameOnboarding()
  const learning = gameOnboardingActive(onboarding)
  const survey = usePlayerSurvey(playerState === 'ready' ? player?.id : undefined, top, !hasExplicitStart() && !learning && (!onboarding || !!onboarding.completionSeen) && !onboarding?.crystalShopIntroPending && !unlockCelebration)
  const [lockedSection, setLockedSection] = useState(false)
  useEffect(() => setLockedSection(false), [top.id, onboarding?.phase])
  const personalizeAvatar = useAvatarPersonalization(player?.id ?? 'onboarding')
  const explicitStart = hasExplicitStart()

  const nav: Nav = useMemo(() => ({
    current: top.id, params: top.params, canBack: stack.length > 1,
    push: (id, params = {}) => { setStack(s => [...s, { id, params }]); window.scrollTo(0, 0) },
    replace: (id, params = {}) => { setStack(s => [...s.slice(0, -1), { id, params }]); window.scrollTo(0, 0) },
    reset: (id, params = {}) => { setStack([{ id, params }]); window.scrollTo(0, 0) },
    back: () => setStack(s => (s.length > 1 ? s.slice(0, -1) : s)),
    tab: i => { setStack([{ id: TABS[i].screen, params: {} }]); window.scrollTo(0, 0) },
  }), [top, stack.length])

  const importingGuest = top.id === 'guest_import'
  const Screen = SCREENS[top.id]?.component
  const finishGuestImport = useCallback<React.ComponentProps<typeof GuestImport>['onDone']>(({ player, post, notice, replyCommentId }) => {
    setPlayer(player)
    clearLandingWorld()
    setRegistrationConsent(false)
    nav.reset('02-6_thread', { post, guestImportNotice: notice, replyCommentId, focusReply: !!replyCommentId })
    clearGuestDemo(readGuestHandoff()?.campaign)
    clearGuestHandoff()
  }, [nav, setPlayer])
  const exitGuestImport = () => {
    clearLandingWorld()
    setRegistrationConsent(false)
    nav.reset('01-3_world')
  }
  const signupAge = signup && needsRegistration()
  const resolvingExistingPlayer = (playerState === 'ready' || playerState === 'missing' && (api.hasPlayer() || !!pendingLandingWorld() || signupAge)) && !explicitStart && top.id === '01-1_invite'
  const visibleScreen = Screen && playerState !== 'loading' && playerState !== 'failed' && !resolvingExistingPlayer ? top.id : undefined
  useEffect(() => {
    if (visibleScreen) { setScreen(visibleScreen); screenView(visibleScreen) }
  }, [visibleScreen])
  useEffect(() => {
    if (explicitStart || top.id !== '01-1_invite' || playerState === 'loading') return
    const handoff = readGuestHandoff()
    const currentPlayerId = api.playerId()
    const world = pendingLandingWorld()
    if (hasAccess() && handoff?.playerId && handoff.worldId === world && (!currentPlayerId || currentPlayerId === handoff.playerId)) {
      setStack([{ id: 'guest_import', params: {} }])
      return
    }
    if (playerState === 'failed') return
    if (currentPlayerId && world && handoff?.worldId === world) {
      clearLandingWorld()
      setRegistrationConsent(false)
      setStack([{ id: '01-3_world', params: {} }])
    } else if (world || signupAge) setStack([{ id: api.hasPlayer() ? '01-3b_world_overview' : '01-2_age', params: { world, fromLanding: true, agree: acceptedRegistrationConsent(), signup: signupAge, onCancelSignup } }])
    else if (playerState === 'ready' || api.hasPlayer()) setStack([{ id: isNextStoryPreview() && playerState === 'ready' ? '03-5_stage' : '01-3_world', params: {} }])
  }, [explicitStart, playerState, top.id, signupAge, onCancelSignup])
  const back = useCallback(() => nav.back(), [nav])
  useEffect(() => syncBackButton(survey.open || stack.length > 1 && top.id !== '02-6_thread', survey.open ? survey.close : back), [stack.length, top.id, back, survey.open, survey.close])

  if (importingGuest) return <GuestImport birthYear={typeof top.params.birthYear === 'number' ? top.params.birthYear : undefined} onDone={finishGuestImport} onExit={exitGuestImport} />
  if (!Screen || playerState === 'loading' || resolvingExistingPlayer) return <div className="app"><div className="screen"><div className="pad" role="status">Загружаем твою игру…</div></div></div>
  if (playerState === 'failed') return <div className="app"><div className="screen"><div className="pad"><p>Не получилось загрузить игру.</p><button className="btn" onClick={() => location.reload()}>Попробовать снова</button></div></div></div>
  const people: React.ContextType<typeof AvatarPeople> = {}
  if (player) {
    people[player.handle] = { address: player.address, ageBand: player.ageBand, personalizeAvatar }
    people[player.id] = people[player.handle]
  }
  const trainingScreen = learning && !top.id.startsWith('06-') && !['01-1_invite', '01-2_age', '01-2b_under14', '05-8_settings'].includes(top.id)
  const tab = trainingScreen ? TAB_OF[top.id] ?? (onboarding?.phase === 'setup' ? 5 : 0) : top.id === '01-3_world' && !player ? undefined : TAB_OF[top.id]
  const settingsPage = ['05-8_settings', '06-4_rules'].includes(top.id)
  const wideTab = tab ?? (player && settingsPage ? 4 : player && ['02-1_compose', '02-6_thread'].includes(top.id) ? 0 : undefined)
  return (
    <NavContext.Provider value={nav}>
      <AvatarWorld.Provider value={(top.params.world as WorldId) ?? player?.world ?? 'edfccf53-65c6-4eaf-8321-2391bc1758bd'}>
      <AvatarPeople.Provider value={people}><div className={`app game-shell${wideTab !== undefined ? ' game-with-rail' : ''}`}>
        {isGameOnboardingPreview() && <div className="game-onboarding-preview-label">DEV-обучение · действия сохраняются в игре <button onClick={() => restartGameOnboardingPreview(player?.worldInstanceId ?? player?.world)}>Начать просмотр заново</button><button onClick={() => { restartGameOnboardingPreview(); nav.push('01-3_world') }}>С выбора мира</button></div>}
        <div key={top.id} className={top.id === '01-3_world' ? 'game-page game-catalog-page worlds-arrival' : 'game-page'}><Screen /></div><DailyTaskNotice player={player} screen={top.id} /><WorldUnlockCelebration /><GameOnboarding lockedSection={lockedSection} />
        {survey.open && <PlayerSurvey onClose={survey.close} />}
        {wideTab !== undefined && (
          <nav className={tab === undefined ? 'game-wide-nav' : 'tabbar'} aria-label="Основная навигация">
            <div className="game-brand"><img src="/android-chrome-192x192.png" alt="" />Реки</div>
            {player && <div className="desktop-invite">
              <InviteShareButton label="Позвать друга" onClick={() => { trackInviteAction('invite_opened'); nav.push('04-3_invite') }} />
            </div>}
            {[5, 0, 1, 2, 3, 4].map(i => { const t = TABS[i]; const locked = learning && (!player || i !== 4 && !(i === 5 && top.id === '01-3_world') && !(i === 0 && onboarding?.phase !== 'setup')); return (i === 2 && !runtimeConfig.features.dm) || (i === 3 && !runtimeConfig.features.friends) ? null : <button key={t.title} aria-current={i === wideTab ? 'page' : undefined} aria-disabled={locked || undefined} className={`${i === wideTab ? 'on' : ''}${locked ? ' locked' : ''}`} onClick={() => { if (locked) { setLockedSection(true); return } setLockedSection(false); if (top.id === t.screen) return; tap('tab', { to: t.screen }); nav.tab(i) }}><b>{t.icon}</b>{t.title}</button> })}
          </nav>
        )}
      </div>
      </AvatarPeople.Provider></AvatarWorld.Provider>
    </NavContext.Provider>
  )
}

export function App() {
  const authenticated = useSyncExternalStore(subscribeAuth, hasAccess)
  const registration = useSyncExternalStore(subscribeAuth, needsRegistration)
  const pendingLogin = useSyncExternalStore(subscribeAuth, hasPendingLogin)
  const resumable = useSyncExternalStore(subscribeAuth, canResumeAuth)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const explicitStart = hasExplicitStart()
  const [landingAccepted, setLandingAccepted] = useState(landingEntryPending)
  const [landingPreview, setLandingPreview] = useState(isLandingPreview)
  const variant = requestedVariant()
  const campaign = landingCampaign(variant)
  const [guestWorld, setGuestWorld] = useState(() => {
    const savedWorld = readGuestWorld(campaign)
    const linkedWorld = landingWorldForVariant(variant)
    if (campaign && savedWorld && savedWorld === linkedWorld && !authenticated && !registration && !resumable && !landingAccepted) {
      assignLanding()
    }
    return !linkedWorld || linkedWorld === savedWorld ? savedWorld : undefined
  })
  const [signup, setSignup] = useState(() => !!readGuestHandoff() && !!pendingLandingWorld() && landingEntryPending())
  const authAttempt = useRef(0)
  const signupVisible = signup && !authenticated
  const guestSignup = signupVisible && !!pendingLandingWorld()
  const missingAccount = registration && landingAuthPending() && !signup && !acceptedRegistrationConsent() && !pendingLandingWorld()
  const showGuest = !explicitStart && ready && !authenticated && !registration && !resumable && !landingAccepted && !!guestWorld
  const showLanding = !showGuest && !explicitStart && (landingPreview || ready && !authenticated && !registration && !resumable && !landingAccepted)
  const showAuth = !showLanding && !showGuest && !explicitStart && ready && !authenticated && !registration
  useEffect(() => {
    if (showAuth && landingAuthPending()) trackLandingAuth('landing_auth_view')
  }, [showAuth])
  useEffect(() => {
    if (signupVisible) trackLandingAuth('landing_registration_view')
  }, [signupVisible])
  useEffect(() => {
    if (missingAccount) trackLandingAuth('landing_login_account_missing')
  }, [missingAccount])
  useEffect(() => { if (registration && !isGameOnboardingPreview()) beginGameOnboarding() }, [registration])
  useEffect(() => {
    if (!isGameOnboardingPreview() && (authenticated || registration) && !missingAccount) {
      setLandingAccepted(true)
      if (authenticated) setSignup(false)
      if (!landingPreview && completeLandingAuth()) {
        if (pendingLandingWorld()) trackLanding('landing_auth_complete')
        trackLandingAuth('landing_auth_verified', { auth_outcome: registration ? 'registration' : 'access' })
      }
    }
  }, [authenticated, registration, landingPreview, missingAccount])
  useEffect(() => {
    if (explicitStart) return
    const provider = pendingAuthProvider()
    if (landingAuthPending() && canResumeAuth()) trackLandingAuth('landing_auth_resume', { auth_provider: provider, auth_action: 'automatic' })
    void startAuth().catch(() => {
      if (landingAuthPending()) trackLandingAuth('landing_auth_exchange_error', { auth_provider: provider })
      setAuthError('Нет соединения с игрой. Проверь подключение и продолжи вход.')
    }).finally(() => setReady(true))
  }, [explicitStart])
  useEffect(() => { if (ready && !authenticated && api.hasPlayer()) api.clearSession() }, [ready, authenticated])
  const cancelSignup = useCallback(() => {
    authAttempt.current++
    clearPendingLogin()
    clearLandingWorld()
    completeLandingAuth()
    setRegistrationConsent(false)
    setAuthError(''); setSignup(false); setLandingAccepted(false)
    window.scrollTo(0, 0)
  }, [])
  const loginExisting = () => {
    authAttempt.current++
    clearPendingLogin()
    beginLandingAuth()
    setRegistrationConsent(false)
    setAuthError(''); setSignup(false)
    trackLandingAuth('landing_login_click')
  }
  const attempt = authAttempt.current
  const finishLogin = (request: () => Promise<unknown>, provider?: AuthProvider, providerReturned = false) => {
    if (attempt !== authAttempt.current) return
    if (provider && providerReturned && landingAuthPending()) trackLandingAuth('landing_auth_provider_result', { auth_provider: provider, auth_outcome: 'proof' })
    setAuthError(''); setBusy(true)
    void request().catch(() => {
      if (landingAuthPending()) trackLandingAuth('landing_auth_exchange_error', { auth_provider: provider })
      setAuthError(hasPendingLogin()
        ? 'Подтверждение входа сохранено. Проверь соединение с игрой и продолжи вход.'
        : 'Не получилось войти. Проверь подключение и попробуй снова.')
    }).finally(() => setBusy(false))
  }
  if (isSurveyPreview()) return <SurveyPreview />
  if (showGuest && guestWorld) return <GuestOnboarding key={guestWorld} worldId={guestWorld} campaign={campaign} onSave={draft => {
    const saved = readGuestHandoff()
    const sameStory = saved?.id && saved.worldId === guestWorld && saved.campaign === campaign && saved.hero === draft.hero && saved.text === draft.text
      && saved.dialogue?.starId === draft.dialogue.starId && saved.dialogue.final === draft.dialogue.final
    const handoff = sameStory
      ? saved.playerId ? saved : { ...saved, reply: draft.reply, dialogue: draft.dialogue }
      : { ...draft, id: crypto.randomUUID(), worldId: guestWorld, campaign }
    if (!saveGuestHandoff(handoff)) return false
    setRegistrationConsent(false)
    beginLandingAuth(guestWorld)
    trackLandingAuth('landing_guest_save_click')
    setSignup(true); setLandingAccepted(true)
    window.scrollTo(0, 0)
    return true
  }} />
  if (showLanding) return <Landing preview={landingPreview} onContinue={worldId => {
    setLandingPreview(false)
    if (worldId) {
      trackLanding('landing_continue')
      trackLandingAuth('landing_guest_start')
      setGuestWorld(worldId)
      return
    }
    loginExisting()
    setLandingAccepted(true)
  }} />
  if (!explicitStart && !ready) return <div className="app"><div className="screen"><div className="pad" role="status">Входим в игру…</div></div></div>
  if (missingAccount) return <TelegramLaunch error="">
    <p role="status">Аккаунт с этим способом входа не найден.</p>
    <button className="btn" onClick={() => { const guest = readGuestHandoff(); if (guest) beginLandingAuth(guest.worldId); setSignup(true); setRegistrationConsent(false) }}>Перейти к регистрации</button>
  </TelegramLaunch>
  if (showAuth) return <TelegramLaunch error={authError} signup={guestSignup} pendingProvider={pendingLogin ? pendingAuthProvider() === 'yandex' ? 'Яндекс ID' : pendingAuthProvider() === 'vk' ? 'VK' : 'Telegram' : undefined}>
    {resumable ? <div className="auth-providers">
      <button className="btn" disabled={busy} onClick={() => {
        const provider = pendingAuthProvider()
        if (landingAuthPending()) trackLandingAuth('landing_auth_resume', { auth_provider: provider, auth_action: 'manual' })
        finishLogin(startAuth, provider)
      }}>{busy ? 'Входим…' : 'Продолжить вход'}</button>
      {pendingLogin && <button className="btn secondary" disabled={busy} onClick={() => {
        if (landingAuthPending()) trackLandingAuth('landing_auth_resume', { auth_provider: pendingAuthProvider(), auth_action: 'restart' })
        clearPendingLogin(); setAuthError('')
      }}>Войти заново</button>}
    </div> : <AuthProviders busy={busy} allowMiniAppLink={!guestSignup}
      onMiniApp={hasInitData() ? () => finishLogin(() => loginMiniApp(), 'telegram') : undefined}
      onTelegram={token => finishLogin(() => loginWidget(token), 'telegram', true)}
      onVk={(token, expiry) => finishLogin(() => loginVk(token, expiry), 'vk', true)}
      onYandex={(token, expiry) => finishLogin(() => loginYandex(token, expiry), 'yandex', true)}
      onSelected={(provider, action) => {
        if (landingAuthPending()) trackLandingAuth('landing_auth_provider_selected', { auth_provider: provider, auth_action: action })
      }}
      onError={(provider, outcome) => {
        if (landingAuthPending()) trackLandingAuth('landing_auth_provider_result', { auth_provider: provider, auth_outcome: outcome })
        setBusy(false); setAuthError('Вход не завершён. Попробуй ещё раз.')
      }} />}
    {signupVisible && <div className="registration-navigation">
      <p>Уже есть аккаунт? <button type="button" className="text-button" disabled={busy} onClick={loginExisting}>Войти</button></p>
      {guestSignup && guestWorld && <button type="button" className="text-button" disabled={busy} onClick={cancelSignup}>Вернуться к посту</button>}
    </div>}
  </TelegramLaunch>
  return <StoreProvider><Shell signup={signup} onCancelSignup={guestSignup && guestWorld ? cancelSignup : undefined} /></StoreProvider>
}
