import { guestSignupLabel, useGuestSession } from '../app/landing/guestSession'
import { tap } from '../app/analytics'
import { gameOnboardingState, onboardingPostSaved, onboardingReplyStarted, onboardingReplySaved, gameOnboardingActive, updateGameOnboarding, useGameOnboarding, nextStoryPostSaved, isGameOnboardingPreview, isNextStoryPreview } from '../app/GameOnboardingState'
import { rememberDailyTaskPost } from '../app/dailyTaskIntro'
import { NextStoryEditorHint } from '../app/NextStory'
import { recordEntryStep } from '../app/landing/openobserve'
import { RepostAction } from '../ui/RepostAction'
import { PostLikeAction } from '../ui/PostLikeAction'
import { QuotedPost } from '../ui/QuotedPost'
import { WorldContext } from '../ui/WorldContext'
import { StoryGoal, StoryGoalContent } from '../ui/StoryGoal'
import { ResultCrowd } from '../ui/ResultCrowd'
import { DailyTasks } from '../ui/DailyTasks'
import { DailyTaskResult, dailyTaskBaseline, type DailyTaskBaseline } from '../ui/DailyTaskResult'
import { useResultHaptics } from '../ui/resultHaptics'
import { BoosterOfferShop, EnergyCountdown, Resources } from '../ui/Resources'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { shareStory, shareURL } from '@tma.js/sdk'
import { api, ApiError } from '../api/client'
import { firstPost, results } from '../api/mock'
import type { BoosterOffer, BoosterStock, CommentT, Player, Post, PostResult, UsedBooster } from '../api/types'
import { useNav } from '../app/nav'
import { usePlayer, useStore } from '../app/store'
import { inTelegram } from '../telegram'
import { Avatar, BottomCTA, Button, Comment, Ribbon, Sheet, TopBar, EnergyBadge, Whisper, fmt, plural } from '../ui'
import { ChannelHead } from './onboarding'
import { track } from '../app/log'
import { contentOf, optionalWorldTemplate, worldOf } from '../api/worldContent'
import { apiBaseUrl, runtimeConfig } from '../app/runtimeConfig'
import { useReferralLink } from '../app/useReferralLink'
import { register } from '.'
import './postResult.css'
import './share.css'
import { hasDesktopPointer, submitOnDesktopEnter, TextField } from '../ui/TextField'
import { completePostDraft, draftKey, hasPostDraft, readPostDraft, readReplyDraft, replyDraftKey, savePostDraft, saveReplyDraft, type PostDraft, type ReplyDraft } from '../app/postDraft'
import { blankWorld, selectDraftOwner, setWorldDraft } from '../app/worldDraft'
import { heroHandle } from '../app/handle'


// 02-1: пост, «Подскажи» дописывает черновик
export function Compose() {
  const guest = useGuestSession(); const profile = useStore()?.player
  const nav = useNav(); const p = guest?.player ?? profile!
  const world = guest ? guest.world : contentOf(p.world)
  const ideas = guest ? [guest.postIdea] : contentOf(p.world).ideas
  const ownHandle = p.handle.trim().replace(/^@+/, '').toLowerCase()
  const mentions = world.stars.flatMap(star => {
    const handle = heroHandle(star.avatarSeed).slice(1)
    return handle && /^[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*$/u.test(handle) && handle.toLowerCase() !== ownHandle
      ? [{ id: star.id, name: star.name, avatarSeed: star.avatarSeed, handle }] : []
  })
  const repostId = typeof nav.params.repostId === 'string' ? nav.params.repostId : undefined
  const key = draftKey(p) + (repostId ? `:quote:${repostId}` : '')
  const mayPrefill = !repostId && typeof nav.params.text !== 'string' && (guest ? guest.text === undefined : !hasPostDraft(key))
  const firstPostConfirmed = nav.params.firstPostConfirmed === true
  const [visibleLength, setVisibleLength] = useState<number | undefined>(() => mayPrefill && firstPostConfirmed ? 0 : undefined)
  const [draft, setDraft] = useState<PostDraft>(() => {
    const saved = guest ? { text: guest.text ?? '', ownWords: guest.text !== undefined } : readPostDraft(key)
    const idea = ideas.find(value => value.trim())
    if (mayPrefill && firstPostConfirmed && idea) return { text: idea, ownWords: false }
    return saved.text.length || guest?.text !== undefined ? saved : { text: typeof nav.params.text === 'string' ? nav.params.text : '', ownWords: true }
  })
  const canPrefill = useRef(!guest && mayPrefill && !firstPostConfirmed)
  const [checkingFirstPost, setCheckingFirstPost] = useState(canPrefill.current)
  const postInput = useRef<HTMLTextAreaElement>(null)
  const text = draft.text
  const [durable, setDurable] = useState(true)
  const edit = (value: string, fromIdea = false) => {
    canPrefill.current = false
    setVisibleLength(undefined)
    const next = { ...draft, text: value, ownWords: fromIdea ? false : value.length === 0 || draft.ownWords }
    setDraft(next)
    if (guest) guest.editPost(value)
    else setDurable(savePostDraft(key, next))
  }
  const selectIdea = (idea: string) => {
    const next = idea.replace(/[«»]/g, '')
    const isIdea = ideas.some(value => value.replace(/[«»]/g, '') === text)
    if (text.trim() && !isIdea && !window.confirm('Заменить написанный текст выбранной идеей?')) return
    edit(next, true)
    if (hasDesktopPointer()) postInput.current?.focus()
  }
  useEffect(() => {
    if (!guest && (draft.text.length || !canPrefill.current)) setDurable(savePostDraft(key, draft))
  }, [key, draft])
  useEffect(() => {
    if (!canPrefill.current) return
    let active = true
    void api.channelPosts(p.worldInstanceId).then(page => {
      const idea = ideas.find(value => value.trim())
      if (active && canPrefill.current && !page.items.length && !page.nextCursor && idea) {
        canPrefill.current = false
        setDurable(savePostDraft(key, { text: idea, ownWords: false }))
        setVisibleLength(0)
        setDraft({ text: idea, ownWords: false })
      }
    }).catch(() => { /* Keep the editor available; an untouched empty draft can retry on reopening. */ })
      .finally(() => { if (active) setCheckingFirstPost(false) })
    return () => { active = false }
  }, [key])
  const revealing = visibleLength !== undefined
  useEffect(() => {
    if (!revealing) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finish = () => setVisibleLength(undefined)
    if (motion.matches) { finish(); return }
    motion.addEventListener('change', finish)
    const started = performance.now()
    const timer = window.setInterval(() => {
      const count = Math.floor((performance.now() - started) / 18)
      setVisibleLength(count >= text.length ? undefined : count)
    }, 30)
    return () => { window.clearInterval(timer); motion.removeEventListener('change', finish) }
  }, [text, revealing])
  const publish = () => {
    if (!text.trim()) return
    if (guest) { nav.replace('02-2_live', { text }); return }
    if (p.postsLeft > 0) {
      track('post_publish', { len: text.length, own_words: draft.ownWords, publication_kind: repostId ? 'quote' : 'post' })
      nav.replace('02-2_live', { text, ownWords: draft.ownWords, repostId })
    } else {
      track('limit_reached')
      nav.replace('02-2b_publish_error', { text, repostId, status: 409, energyEmpty: true })
    }
  }
  return (
    <div className="screen no-tab game-columns compose-screen">
      <TopBar onBack={nav.back} title={repostId ? "Репост со своим текстом" : "Новый пост"} rightPlain right={guest ? <EnergyBadge value={p.postsLeft} /> : <Resources player={profile!} />} />
      <WorldContext world={p.world}>
        {!guest && <DailyTasks editor repost={!!repostId} />}
        {!repostId && (guest ? <StoryGoalContent goal={guest.goal} firstStep /> : <StoryGoal world={p.world} firstStep />)}
      </WorldContext>
      <div className={guest?.postPrompt ? 'pad guest-story-compose' : 'pad'}>
        {repostId && <QuotedPost repostId={repostId} />}
        {guest?.postPrompt && <figure className="guest-compose-prompt">
          <Avatar seed={guest.postPrompt.avatar} label="" size={36} avatarStyle={guest.world.avatarStyle} mode="default" />
          <div>
            <figcaption>{guest.postPrompt.name}</figcaption>
            <blockquote>«{guest.postPrompt.text}»</blockquote>
          </div>
        </figure>}
        <TextField inputRef={postInput} label={guest?.postPrompt?.label ?? "Твой пост"} value={text} mentions={mentions} onSubmit={publish} visibleLength={visibleLength} onInteract={() => { canPrefill.current = false; setVisibleLength(undefined) }} fromIdea={!draft.ownWords} onChange={edit} maxLength={500} rows={guest?.postPrompt ? 4 : 6} placeholder="Расскажи, что произошло…" />
        {guest?.postPrompt ? text !== guest.postIdea && <button className="text-button guest-compose-restore" type="button" onClick={() => selectIdea(guest.postIdea)}>Вставить готовый ответ</button>
          : !repostId && <div className="compose-ideas"><div className="small muted">О чём написать</div>{ideas.slice(0, 3).map(idea => <button className="opt" key={idea} onClick={() => selectIdea(idea)}>{idea}</button>)}{text.length > 0 && <p className="small muted">Идею можно дописать своими словами.</p>}</div>}
        {checkingFirstPost && <p className="small muted" role="status">Проверяем историю публикаций…</p>}
        {!durable && <p className="small muted" role="status">Черновик доступен в этой сессии. Хранилище устройства недоступно.</p>}
      </div>
      <BottomCTA main="Опубликовать" shortcut={<kbd className="enter-shortcut" title="Enter в поле поста. Shift+Enter добавляет строку.">↵ Enter</kbd>}
        hint={!guest && !repostId && profile && <NextStoryEditorHint player={profile} />} disabled={!text.trim()} onMain={publish} />
    </div>
  )
}

const boosterTitles = {
  viralCard: 'Сработала виральная карта',
  flopGuard: 'Сработал флоп-гард',
}

// 02-2: живая реакция 3–4 с, потом итог одной карточкой
export function Live() {
  const guest = useGuestSession(); const store = useStore()
  const nav = useNav(); const p = guest?.player ?? store.player!
  const text = guest?.text ?? (nav.params.text as string) ?? firstPost.text
  const [floats, setFloats] = useState<{ id: number; emoji: string; x: number }[]>([])
  const [views, setViews] = useState(0)
  const [typing, setTyping] = useState<string | null>(null)
  const [phase, setPhase] = useState<'generating' | 'reacting'>('generating')
  const [usedBooster, setUsedBooster] = useState<UsedBooster>()
  useEffect(() => {
    if (guest) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const reaction = setTimeout(() => {
        setViews(guest.post.views); setPhase('reacting'); setTyping(guest.speaker)
        if (!reduced && guest.post.likes > 0) setFloats([12, 31, 48, 69, 86].map((x, id) => ({ id, emoji: '♡', x })))
      }, reduced ? 0 : 230)
      const finish = setTimeout(() => nav.replace('02-3_result'), reduced ? 0 : 1530)
      return () => { clearTimeout(reaction); clearTimeout(finish) }
    }
    const { patch, refresh } = store
    let active = true
    const start = setTimeout(() => { void (async () => {
      const dailyBaseline = dailyTaskBaseline(store.player!)
      const onboarding = gameOnboardingState()
      const firstPost = onboarding?.phase === 'post' && !nav.params.repostId
      let created: Awaited<ReturnType<typeof api.createPost>>
      try {
        created = await api.createPost(text, nav.params.ownWords !== false, typeof nav.params.repostId === 'string' ? nav.params.repostId : undefined)
      } catch (cause) {
        if (!active) return
        if (firstPost) track('onboarding_step', { step: 'post_save', ok: false, kind: cause instanceof ApiError ? String(cause.status) : 'unconfirmed' })
        if (cause instanceof ApiError && cause.problemType === 'urn:reki:problem:crisis') { nav.replace(p.ageBand === '14-17' || !p.ageBand ? '06-2_crisis' : '06-3_crisis_adult'); return }
        nav.replace('02-2b_publish_error', { text, repostId: nav.params.repostId, status: cause instanceof ApiError ? cause.status : undefined, uncertain: !(cause instanceof ApiError) || (cause.status >= 500 && cause.status !== 503) })
        return
      }
      if (!nav.params.repostId) {
        const worldId = p.worldInstanceId ?? p.world
        if (!created.post.repostId && !isGameOnboardingPreview() && !isNextStoryPreview()) {
          rememberDailyTaskPost(p.id, created.post.id, firstPost && onboarding?.worldId === worldId)
        }
        onboardingPostSaved(worldId, created.post.id)
        nextStoryPostSaved(worldId)
      }
      if (!active) return
      if (!nav.params.repostId || text.length > 0) completePostDraft(draftKey(p) + (typeof nav.params.repostId === 'string' ? `:quote:${nav.params.repostId}` : ''), text)
      const latest = await refresh()
      if (!active) return
      if (!latest) patch({ postsLeft: Math.max(0, p.postsLeft - 1), subs: Math.max(0, p.subs + created.result.delta) })
      setViews(created.post.views)
      const { virality } = created.result
      if (virality === 'viralCard' || virality === 'flopGuard') {
        setUsedBooster(virality)
        tap('booster_used', { kind: virality })
      }
      setPhase('reacting')
      setFloats(created.post.likes > 0 ? [{ id: 0, emoji: '♡', x: 45 }] : [])
      const star = contentOf(p.world).stars.find(item => `Star_${item.id}` === created.predictedAuthorId)
      setTyping(star?.name ?? 'Звезда')
      const starTask = dailyBaseline.tasks.find(task => task.type === 'starComment' && !task.done)
      const commentPromise = api.initialComment(created.post.id, created.predictedAuthorId).catch(() => null).then(saved => {
        if (firstPost) track('onboarding_step', { step: 'initial_reaction_result', ok: !!saved?.comments.length })
        return saved
      })
      const dailyAfterPost = latest && dailyTaskBaseline(latest)
      const dailyAfterStar = commentPromise.then(async saved => {
        if (created.post.repostId || !starTask?.starId || !saved?.comments.some(comment => comment.authorId === `Star_${starTask.starId}`)) return
        const confirmed = await refresh()
        return confirmed && dailyTaskBaseline(confirmed)
      })
      await new Promise(resolve => setTimeout(resolve, 1300))
      if (!active) return
      setTyping(null)
      const result = created.result
      track('post_result', { delta: result.delta, virality: result.virality, publication_kind: nav.params.repostId ? text.length ? 'quote' : 'repost' : 'post' })
      const screen = {
        none: '02-3_result', viral: '02-5_viral', flop: '02-4_flop',
        viralCard: '02-5_viral', flopGuard: '02-3_result',
      }[result.virality]
      nav.replace(screen, { result, post: created.post, boosterStock: latest?.boosterStock, subscriberCountBeforePost: p.subs, dailyBaseline, dailyAfterPost, dailyAfterStar, commentPromise, predictedAuthorId: created.predictedAuthorId })
    })() }, 0)
    return () => { active = false; clearTimeout(start) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="screen">
      <ChannelHead spentBooster={usedBooster} />

      <div className="pad" style={{ position: 'relative' }}>
        <div className="card" style={{ boxShadow: '0 0 0 2px rgba(255,107,139,.6),0 0 44px rgba(255,107,139,.35)', marginBottom: 12 }}>
          <div className="small" style={{ color: 'var(--accent)', marginBottom: 6 }} aria-live="polite">{phase === 'generating' ? 'готовим публикацию' : 'только что опубликовано'}</div>{text}{!guest && <QuotedPost repostId={typeof nav.params.repostId === 'string' ? nav.params.repostId : undefined} />}
          {phase === 'reacting'
            ? <div className="small muted" role="status" style={{ marginTop: 16 }}>👁 {fmt(views)} · Появляются реакции…</div>
            : <div className="live-current" aria-hidden="true"><span /></div>}
        </div>
        <div style={{ position: 'absolute', right: 14, top: 120, width: 120, height: 200, pointerEvents: 'none' }}>
          {floats.map(f => <span key={f.id} className="float-react" style={{ left: `${f.x}%`, bottom: 0, fontSize: 24 }}>{f.emoji}</span>)}
        </div>
        {usedBooster && <div className="live-booster" role="status">
          <span className={`booster-result-mark${usedBooster === 'flopGuard' ? ' booster-result-mark--guard' : ''}`} aria-hidden="true">{usedBooster === 'viralCard' ? '↗' : '✦'}</span>
          <div><b>{boosterTitles[usedBooster]}</b><p className="small muted">Собираем итог…</p></div>
        </div>}
        {typing && <div className="muted small row" style={{ gap: 8 }}>{typing} {guest && guest.post.comments.length > 1 ? 'печатают…' : 'печатает…'}</div>}
      </div>
      {!usedBooster && <div className="small muted" style={{ position: 'fixed', bottom: 96, left: 0, right: 0, textAlign: 'center' }} aria-live="polite">{phase === 'generating' ? 'готовим пост' : 'Собираем итог…'}</div>}
    </div>
  )
}

function PublishError() {
  const nav = useNav()
  const { player, refresh } = useStore()
  const text = typeof nav.params.text === 'string' ? nav.params.text : firstPost.text.replace(' 🫠', '')
  const uncertain = nav.params.uncertain === true
  const status = nav.params.status as number | undefined
  const knownEmpty = nav.params.energyEmpty === true
  const conflict = !uncertain && status === 409
  const [confirmedEmpty, setConfirmedEmpty] = useState<boolean | undefined>()
  useEffect(() => {
    if (!conflict || knownEmpty) return
    let active = true
    void refresh().then(profile => {
      if (active) setConfirmedEmpty(profile?.postsLeft === 0)
    })
    return () => { active = false }
  }, [conflict, knownEmpty, refresh])
  const energyEmpty = conflict && (knownEmpty || confirmedEmpty === true)
  const checking = conflict && !knownEmpty && confirmedEmpty === undefined
  const explanation = uncertain ? 'Не удалось подтвердить публикацию. Проверь канал, прежде чем отправлять пост снова.'
    : checking ? 'Проверяем остаток энергии. Черновик сохранён.'
    : status === 422 ? 'Так не получится, попробуй по-другому. Черновик сохранён.'
    : status === 503 ? 'Не получилось подготовить публикацию. Твой текст сохранён, попробуй позже.'
    : 'Не получилось опубликовать пост. Текст сохранён.'
  const openDraft = () => nav.replace('02-1_compose', { text, repostId: nav.params.repostId })

  return (
    <div className="screen no-tab">
      <ChannelHead />
      <div className="pad" style={{ opacity: .45 }}><div className="card"><div className="small muted">{uncertain ? 'статус неизвестен' : 'не опубликовано'}</div>{text}</div></div>
      <div className="sheet-bg" style={{ background: 'rgba(8,8,12,.65)' }}>
        <div className="sheet energy-wait-sheet" role="alert" aria-live="assertive">
          <h2>{energyEmpty ? 'Энергия закончилась' : uncertain ? 'Не удалось подтвердить публикацию' : 'Пост не опубликован'}</h2>
          {energyEmpty && player ? <>
            <p className="muted">Черновик сохранён.</p>
            <EnergyCountdown player={player} />
            <Button onClick={() => nav.replace('03-3_feed')}>В ленту</Button>
            <Button secondary onClick={openDraft}>К черновику</Button>
          </> : <>
            <p className="muted">{explanation}</p>
            <Button onClick={openDraft}>Изменить текст</Button>
            <Button secondary onClick={() => nav.replace('03-5_stage')}>В канал</Button>
          </>}
        </div>
      </div>
    </div>
  )
}

const resultNumber = new Intl.NumberFormat('ru-RU')
const resultChange = new Intl.NumberFormat('ru-RU', { signDisplay: 'exceptZero' })
const viewedResults = new Set<string>()
const shownBoosterOffers = new Set<string>()
function firstBoosterOfferView(postId: string) {
  if (shownBoosterOffers.has(postId)) return false
  shownBoosterOffers.add(postId)
  return true
}

function useResultCount(total: number, duration: number) {
  const [shown, setShown] = useState(() =>
    document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('shot') ? total : 0)
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!total || motion.matches || document.hidden || new URLSearchParams(location.search).has('shot')) {
      setShown(total)
      return
    }
    const start = performance.now()
    let frame = 0
    const finish = () => { cancelAnimationFrame(frame); setShown(total) }
    const pause = () => { if (document.hidden || motion.matches) finish() }
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - start) / duration))
      setShown(Math.min(total - Number(progress < 1), Math.round(total * (1 - (1 - progress) ** 3))))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    setShown(0)
    frame = requestAnimationFrame(tick)
    document.addEventListener('visibilitychange', pause)
    motion.addEventListener('change', pause)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', pause)
      motion.removeEventListener('change', pause)
    }
  }, [total, duration])
  return shown
}

function GuestResultCount({ total }: { total: number }) {
  const shown = useResultCount(total, 1250)
  return <span className="guest-result-count">
    <span>{resultNumber.format(total)}</span>
    <span aria-hidden="true">{resultNumber.format(shown)}</span>
  </span>
}

function ResultDelta({ delta }: { delta: number }) {
  const total = Math.abs(delta)
  const shown = useResultCount(total, 720)
  if (!delta) return <div className="post-result-delta"><span>Подписчиков столько же</span></div>
  const sign = delta > 0 ? '+' : '−'
  const unit = plural(total, 'подписчик', 'подписчика', 'подписчиков')
  return <div className={`post-result-delta ${delta > 0 ? 'up' : 'down'}`} role="group" aria-label={`${sign}${resultNumber.format(total)} ${unit}`}>
    <b aria-hidden="true">{sign}{resultNumber.format(shown)}</b> <span aria-hidden="true">{unit}</span>
  </div>
}

function continuationHint(text: string | undefined, world: ReturnType<typeof worldOf> | undefined) {
  if (!world || !text?.trim() || text.trim().length > 90 || /[?？]/.test(text)) return ''
  const prompt = world.firstPrompt.trim()
  const premise = (prompt || world.firstContext.trim() || world.description.trim()).replace(/\s+/g, ' ')
  if (!premise) return ''
  const excerpt = premise.length > 140 ? premise.slice(0, 140).replace(/\s+\S*$/, '') + '…' : premise
  return prompt ? excerpt : `Спроси, что герой знает об этом. «${excerpt}»`
}

function ResultCard({ r, post: initialPost, theme }: { r: PostResult; post: Post; theme: 'normal' | 'flop' | 'viral' }) {
  const guest = useGuestSession(); const store = useStore()
  const nav = useNav(); const player = guest?.player ?? store.player!
  const dailyBaseline = nav.params.dailyBaseline as DailyTaskBaseline | undefined
  const dailyAfterPost = nav.params.dailyAfterPost as DailyTaskBaseline | undefined
  const dailyAfterStar = nav.params.dailyAfterStar as Promise<DailyTaskBaseline | undefined> | undefined
  const pulse = useResultHaptics()
  const onboarding = useGameOnboarding()
  const [post, setPost] = useState(initialPost)
  const [commentFailed, setCommentFailed] = useState(false)
  const [offerShopOpen, setOfferShopOpen] = useState(false)
  const [offerPurchased, setOfferPurchased] = useState(false)
  const commentPromise = nav.params.commentPromise as Promise<Post | null> | undefined
  useEffect(() => {
    if (guest) return
    let active = true
    void commentPromise?.then(saved => {
      if (!active) return
      if (saved) setPost(current => ({ ...current, comments: saved.comments }))
      else setCommentFailed(true)
    }, () => { if (active) setCommentFailed(true) })
    return () => { active = false }
  }, [commentPromise, guest])
  const closeButton = useRef<HTMLButtonElement>(null), dialog = useRef<HTMLDivElement>(null)
  useEffect(() => {
    closeButton.current?.focus({ preventScroll: true })
    const keyboard = (event: KeyboardEvent) => {
      if (document.querySelector('[data-crystal-shop]')) return
      if (event.key === 'Escape') nav.replace('03-5_stage')
      if (event.key !== 'Tab') return
      const items = dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),summary,a[href]')
      if (!items?.length) return
      const first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', keyboard)
    return () => document.removeEventListener('keydown', keyboard)
  }, [nav])
  const viral = theme === 'viral'
  const world = guest ? undefined : worldOf(player.world)
  const customWorld = world && !optionalWorldTemplate(world) ? world : undefined
  const stars = guest?.world.stars ?? contentOf(player.world).stars
  const comment = post.comments.find(item => item.star && !item.hidden && (!customWorld || stars.some(star => `Star_${star.id}` === item.authorId)))
  const guestReactions = guest?.post.comments.filter(item => item.star && (!item.parentCommentId || item.parentCommentId === 'guest-other')) ?? []
  const fallback = r.bestComment
  const actor = stars.find(item => `Star_${item.id}` === comment?.authorId)
    ?? stars.find(item => item.avatarSeed === (comment?.avatar ?? fallback?.avatar))
    ?? stars.find(item => `Star_${item.id}` === nav.params.predictedAuthorId)
  const commentText = comment?.text ?? fallback?.text
  const speaker = actor?.name ?? comment?.author
  const handle = heroHandle(comment?.handle ?? actor?.avatarSeed ?? '')
  const continuation = continuationHint(commentText, customWorld)
  const waitingForReply = !!customWorld && !comment && !commentFailed && !!commentPromise
  const openConversation = () => {
    if (guest) { guest.signUp(); return }
    tap('post_open_conversation', { ok: !!comment })
    const replyCommentId = customWorld ? comment?.id : undefined
    const params = { post, commentPromise, focusReply: !replyCommentId, replyCommentId }
    if (!params.replyCommentId) { nav.replace('02-6_thread', params); return }
    flushSync(() => nav.replace('02-6_thread', params))
    document.getElementById('thread-reply-input')?.focus({ preventScroll: true })
    document.getElementById(`reply-comment-${params.replyCommentId}`)?.scrollIntoView({ block: 'center' })
  }
  const savedPost = nav.params.post as Post | undefined
  const realPost = !guest && savedPost?.id === r.postId ? savedPost : undefined
  const viewedPostId = realPost?.id
  const kind = r.delta > 0 ? 'gain' : r.delta < 0 ? 'loss' : 'unchanged'
  const publicationKind = realPost?.repostId ? realPost.text.length ? 'quote' : 'repost' : 'post'
  useEffect(() => {
    if (!viewedPostId) return
    let frame = 0
    const seen = () => {
      if (document.hidden || viewedResults.has(viewedPostId)) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (document.hidden || viewedResults.has(viewedPostId) || !dialog.current?.isConnected) return
        viewedResults.add(viewedPostId)
        tap('result_card_viewed', { kind, publication_kind: publicationKind })
      })
    }
    seen()
    document.addEventListener('visibilitychange', seen)
    return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', seen) }
  }, [viewedPostId, kind, publicationKind])
  const entryReaction = useRef('')
  useEffect(() => {
    if (guest) return
    const seen = () => {
      if (document.visibilityState !== 'visible' || !commentText?.trim() || entryReaction.current === post.id) return
      entryReaction.current = post.id
      recordEntryStep('landing_reaction_viewed', post.id)
    }
    seen()
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [commentText, post.id])
  const additive = r.whys.filter(why => /^[+−-]\d+(?:[.,]\d+)?$/.test(why.value))
  const explainsDelta = additive.length > 0 && additive.reduce((sum, why) => sum + Number(why.value.replace('−', '-').replace(',', '.')), 0) === r.delta
  const boosterStock = nav.params.boosterStock as BoosterStock | undefined
  const boosted = r.virality === 'viralCard' || r.virality === 'flopGuard'
  const before = typeof nav.params.subscriberCountBeforePost === 'number' ? nav.params.subscriberCountBeforePost : undefined
  // The server consumes an eligible card automatically and reports its own outcome.
  const offer = realPost && store.player?.energyWallet && !post.repostId && (!offerPurchased || offerShopOpen)
    ? estimateBoosterOffer(r, store.player.drama, before) : undefined
  useEffect(() => {
    if (offer && firstBoosterOfferView(post.id)) tap('booster_offer_view', { kind: offer.kind })
  }, [offer, post.id])
  const awards = boosted ? r.ribbons.filter(award => award.title !== 'залёт') : r.ribbons
  const crowd = (guest ? r.views : r.delta) !== 0 && <ResultCrowd key={post.id} delta={guest ? r.views : r.delta} representsViews={!!guest} publication={guest ? `guest:${player.world}:${player.handle}` : post.id}
    world={player.world} avatarStyle={guest?.world.avatarStyle ?? store?.player?.avatarStyle} onPulse={guest || realPost ? pulse : undefined} />
  return (
    <div className="screen no-tab">
      <ChannelHead />
      <div className="pad" style={{ opacity: .45 }}><div className="card"><div className="small muted">только что</div>{post.text}{!guest && <QuotedPost repostId={post.repostId} />}<div style={{ marginTop: 8 }}><span className="small muted">♡ {fmt(post.likes)}</span><span className="small muted" style={{ float: 'right' }}>👁 {fmt(r.views)}</span></div></div></div>
      <div className="sheet-bg post-result-backdrop" style={{ background: 'rgba(8,8,12,.55)' }}>
        <div ref={dialog} role="dialog" aria-modal={offerShopOpen ? undefined : true} aria-hidden={offerShopOpen || undefined} inert={offerShopOpen} aria-label={guest ? "Результат демо" : "Пост опубликован"} className={`sheet post-result${viral ? ' post-result--viral' : ''}${boosted || offer ? ' post-result--boosted' : ''}${guestReactions.length > 1 ? ' guest-result--multiple' : ''}`}>
          <button ref={closeButton} className="result-close" aria-label="Закрыть итог и вернуться в канал" onClick={() => nav.replace('03-5_stage')} />
          <div className="post-result-title"><span className="post-result-check" aria-hidden="true">✓</span><span>{guest ? `Пост залетел в демо · ${player.name}` : 'Пост опубликован'}</span></div>
          <div className="post-result-content">
            {boosted && <div className="post-result-highlight"><ResultDelta key={post.id} delta={r.delta} /></div>}
            <div className="post-result-overview">
              {guest ? <div className="post-result-delta up"><b><GuestResultCount total={r.views} /></b> <span>просмотров</span></div>
                : !boosted && <ResultDelta key={post.id} delta={r.delta} />}
              {boosted && <ResultBooster result={r} stock={boosterStock} />}
              {offer && store.player && <ResultBoosterOffer offer={offer} result={r} player={store.player} onOpenChange={setOfferShopOpen} onPurchased={() => setOfferPurchased(true)} />}
              <dl className="post-result-stats small muted">
                {guest ? <div><dt>Подписчики</dt><dd>{resultNumber.format(player.subs)}</dd></div>
                  : !offer && <div><dt>Просмотры</dt><dd>{resultNumber.format(r.views)}</dd></div>}
                {!boosted && <div><dt>Лайки</dt><dd>{guest ? <GuestResultCount total={post.likes} /> : resultNumber.format(post.likes)}</dd></div>}
              </dl>
            </div>
            {crowd}
            <div className="post-result-followup">
              {realPost && dailyBaseline && <DailyTaskResult key={post.id} baseline={dailyBaseline}
                afterPost={dailyAfterPost} afterStar={dailyAfterStar} postId={post.id} onPulse={pulse} />}
              {guestReactions.length > 1 ? <section className="post-result-reaction guest-result-reactions" aria-label="Ответы персонажей">
                {guestReactions.map(reaction => <div className="guest-result-reply" key={reaction.id}>
                  <Avatar seed={reaction.avatar} label={reaction.author} size={26} avatarStyle={guest?.world.avatarStyle} mode="default" />
                  <div><strong>{reaction.author}</strong><p>{reaction.text}</p></div>
                </div>)}
              </section> : <section className="post-result-reaction" aria-label="Ответ персонажа">
                <div className="row"><Avatar seed={comment?.avatar ?? actor?.avatarSeed ?? fallback?.avatar} label={speaker ?? 'Персонаж'} size={boosted ? 32 : 40} avatarStyle={guest?.world.avatarStyle} mode="default" /><div><strong>{speaker ?? 'Персонаж'}</strong>{handle && <span className="small muted result-hero-handle">{handle}</span>}<div className="small muted">{guest?.world.title ?? world?.title} · AI-персонаж</div></div></div>
                {commentText ? <p>{commentText}</p> : <p className="muted" role="status">{commentFailed || !commentPromise ? 'Ответ персонажа пока не загрузился.' : 'Персонаж готовит ответ…'}</p>}
                {continuation && <p className="small muted world-reply-hint"><b>Как продолжить</b> {continuation}</p>}
              </section>}
              <div className="post-result-tools">
                {!guest && (r.whys.length > 0 || awards.length > 0) && <details className="result-details"><summary>Разбор поста</summary>
                  <div>{r.whys.map((why, i) => <span key={`${why.label}:${i}`} className="chip">{({ star: '⭐', brave: '🔥', humor: '😂', topic: '🎯', reach: '👁' } as Record<string, string>)[why.icon] ?? why.icon} {why.label} {(!/^[+−-]/.test(why.value) || explainsDelta) && <b className={/^[+×]/.test(why.value) ? 'up' : 'down'}>{why.value}</b>}</span>)}</div>
                  <div className="result-awards">{awards.map(award => <Ribbon key={award.title} icon={award.icon} title={award.title} sub={award.sub} />)}</div>
                </details>}
              </div>
            </div>
          </div>
          <div className={guest ? "post-result-actions post-result-actions--guest" : "post-result-actions"}>
            {guest?.hint}
            <span data-game-onboarding-post={comment ? post.id : undefined}><Button onClick={openConversation} disabled={waitingForReply}>
              {guest ? guestSignupLabel : waitingForReply ? 'Ждём ответ героя…' : commentText ? (!boosted && !offer && speaker ? `Ответить · ${speaker}` : 'Ответить') : 'Комментировать'}
            </Button></span>
            {!guest && !gameOnboardingActive(onboarding) && <Button secondary onClick={() => { tap('result_open_next_post'); nav.replace('02-1_compose') }}>Новый пост</Button>}
          </div>
        </div>
      </div>
    </div>
  )
}

function ResultBoosterOffer({ offer, result, player, onOpenChange, onPurchased }: {
  offer: BoosterOffer; result: PostResult; player: Player; onOpenChange: (open: boolean) => void; onPurchased: () => void
}) {
  const viral = offer.kind === 'viralCard'
  return <section className={`post-result-booster booster-offer${viral ? '' : ' post-result-booster--guard'}`}>
    <div className="booster-offer-head">
      <span className="booster-result-mark" aria-hidden="true">{viral ? '↗' : '✦'}</span>
      <div><strong>{viral ? 'Что дала бы виральная карта' : 'Что дал бы флоп-гард'}</strong>
        <div className="small muted">{viral ? 'Виральные карты закончились' : 'Флоп-гарды закончились'}</div></div>
    </div>
    <table className="booster-comparison" aria-label="Итог поста и результат с картой">
      <thead><tr><td></td><th scope="col">Твой итог</th><th scope="col">С картой</th></tr></thead>
      <tbody>
        <tr><th scope="row">Подписчики</th><td>{resultChange.format(result.delta)}</td><td>{offer.delta === undefined ? 'Прирост' : resultChange.format(offer.delta)}</td></tr>
        <tr><th scope="row">Просмотры</th><td>{resultNumber.format(result.views)}</td><td>{resultNumber.format(offer.views)}</td></tr>
      </tbody>
    </table>
    <BoosterOfferShop player={player} kind={offer.kind} onOpenChange={onOpenChange} onPurchased={onPurchased} />
  </section>
}

function estimateBoosterOffer(result: PostResult, drama: Player['drama'], before?: number): BoosterOffer | undefined {
  // Published pack settings. Subscriber growth before rounding and the current server tuning can differ.
  if (result.virality === 'none') {
    return { kind: 'viralCard', delta: result.delta * 9, views: result.views * 9 }
  }
  if (result.virality === 'flop') {
    const loss = Math.abs(result.delta)
    const dramaMultiplier = { off: 1, soft: 1.1, mid: 1.25, hot: 1.5 }[drama]
    const delta = before !== undefined && loss > 1 && loss < before && dramaMultiplier
      ? Math.max(1, Math.round(loss / dramaMultiplier)) : undefined
    return { kind: 'flopGuard', delta, views: result.views + 5 }
  }
}

function ResultBooster({ result, stock }: { result: PostResult; stock?: BoosterStock }) {
  const viral = result.virality === 'viralCard'
  const remaining = stock && (viral ? stock.viralCharges : stock.flopGuardCharges)
  return <section className={`post-result-booster${viral ? '' : ' post-result-booster--guard'}`}>
    <div className="post-result-booster-head">
      <span className="booster-result-mark" aria-hidden="true">{viral ? '↗' : '✦'}</span>
      <strong>{boosterTitles[viral ? 'viralCard' : 'flopGuard']}</strong>
      {remaining !== undefined && <span className="post-result-booster-stock">Осталось {resultNumber.format(remaining)}</span>}
    </div>
    <p className="small">{viral ? 'Карта дала посту залёт.' : 'Карта превратила отписки в прирост и добавила просмотры.'}</p>
  </section>
}

export const Result = () => { const n = useNav(); const guest = useGuestSession(); if (guest) return <ResultCard r={guest.result} post={guest.post} theme="normal" />; const r = (n.params.result as PostResult) ?? results.normal; return <ResultCard r={r} post={(n.params.post as Post) ?? { ...firstPost, id: r.postId, text: (n.params.text as string) ?? firstPost.text }} theme="normal" /> }
const Flop = () => { const n = useNav(); const r = (n.params.result as PostResult) ?? results.flop; return <ResultCard r={r} post={(n.params.post as Post) ?? { ...firstPost, id: r.postId, text: (n.params.text as string) ?? 'сегодня сдавала пробник по ЕГЭ, всё сложно' }} theme="flop" /> }
const Viral = () => { const n = useNav(); const r = (n.params.result as PostResult) ?? results.viral; return <ResultCard r={r} post={(n.params.post as Post) ?? { ...firstPost, id: r.postId, text: (n.params.text as string) ?? firstPost.text }} theme="viral" /> }

// 02-6: комментарий игрока сохраняется сразу, затем каждая звезда генерируется и сохраняется отдельно.
export function Thread() {
  const guest = useGuestSession()
  const nav = useNav()
  const onboarding = useGameOnboarding()
  const store = useStore()
  const player = guest?.player ?? store.player!
  const publishedPost = guest?.post ?? (nav.params.post as Post | undefined)
  const postId = typeof nav.params.postId === 'string' ? nav.params.postId : publishedPost?.id
  const explicitReplyId = typeof nav.params.replyCommentId === 'string' ? nav.params.replyCommentId : undefined
  const directReply = explicitReplyId && publishedPost?.comments.some(comment => comment.id === explicitReplyId && comment.star && !comment.hidden) ? explicitReplyId : null
  const stars = guest?.world.stars ?? contentOf(player.world).stars
  const world = guest ? undefined : worldOf(player.world)
  const customWorld = world && !optionalWorldTemplate(world) ? world : undefined
  const starIds = stars.map(star => star.id).join('\0')
  const threadKey = replyDraftKey(player, postId)
  const fresh = (commentId: string | null = null): ReplyDraft => ({ requestId: crypto.randomUUID(), commentId, text: '', submitted: false })
  const readDraft = (): ReplyDraft => {
    if (guest) return { requestId: 'guest-reply', commentId: publishedPost?.comments[0]?.id ?? null, text: guest.reply, submitted: guest.replySubmitted }
    const saved = readReplyDraft(threadKey)
    if (saved && directReply && directReply !== saved.commentId) return { ...fresh(directReply), text: saved.text }
    return saved ?? fresh(directReply)
  }
  const [draft, setDraft] = useState<ReplyDraft>(readDraft)
  const [post, setPost] = useState<Post | null>(() => publishedPost ?? (postId ? null : firstPost))
  const [load, setLoad] = useState<'ready' | 'loading' | 'error' | 'unavailable'>(() => post ? 'ready' : 'loading')
  const [loadedKey, setLoadedKey] = useState(threadKey)
  const [reloadToken, setReloadToken] = useState(0)
  const [sending, setSending] = useState(false)
  const [typingName, setTypingName] = useState<string | null>(null)
  const [replyError, setReplyError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const replyInput = useRef<HTMLTextAreaElement>(null)
  const threadRoot = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    const root = threadRoot.current
    if (!root || !viewport) return
    const positionReply = () => root.style.setProperty('--reply-keyboard-inset', `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`)
    const revealTarget = () => {
      positionReply()
      if (!directReply || document.activeElement !== replyInput.current) return
      const target = document.getElementById(`reply-comment-${directReply}`)?.getBoundingClientRect()
      if (!target) return
      const visibleTop = viewport.offsetTop + 58
      if (target.top < visibleTop || target.bottom > viewport.offsetTop + viewport.height - 100) {
        window.scrollBy(0, target.top - visibleTop - 8)
      }
    }
    positionReply()
    viewport.addEventListener('resize', revealTarget)
    viewport.addEventListener('scroll', positionReply)
    return () => { viewport.removeEventListener('resize', revealTarget); viewport.removeEventListener('scroll', positionReply) }
  }, [directReply, load])
  useLayoutEffect(() => {
    const input = replyInput.current
    if (!input) return
    const scrollTop = input.scrollTop
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight}px`
    input.scrollTop = document.activeElement === input && input.selectionStart === input.value.length
      ? input.scrollHeight : scrollTop
  }, [draft.text, load, threadKey])
  const controller = useRef<AbortController | null>(null)
  const activeKey = useRef(threadKey)
  activeKey.current = threadKey
  if (loadedKey !== threadKey) {
    setLoadedKey(threadKey); setPost(publishedPost ?? (postId ? null : firstPost))
    setLoad(postId ? 'loading' : 'ready'); setDraft(readDraft()); setSending(false); setTypingName(null); setReplyError('')
  }
  useEffect(() => {
    if (guest || loadedKey !== threadKey) return
    saveReplyDraft(threadKey, draft)
  }, [draft, loadedKey, threadKey])
  useEffect(() => () => { controller.current?.abort() }, [threadKey])
  useEffect(() => {
    if (guest || !postId) return
    let alive = true
    if (!directReply || reloadToken) setLoad('loading')
    api.post(postId).then(found => {
      if (!alive) return
      if (!found) { setPost(null); setLoad('unavailable'); return }
      setPost(found); setLoad('ready')
      const saved = found.comments.find(comment => comment.requestId === draft.requestId && (comment.parentCommentId ?? null) === draft.commentId && comment.text === draft.text)
      if (saved && onboarding?.postId && ['reaction', 'reply'].includes(onboarding.phase)) {
        const recipient = saved.parentCommentId ? found.comments.find(comment => comment.id === saved.parentCommentId)?.authorId : found.authorId
        if (stars.some(star => `Star_${star.id}` === recipient) && found.id === (onboarding.conversationPostId ?? onboarding.postId)) {
          updateGameOnboarding({ phase: 'reply', conversationPostId: found.id })
          onboardingReplyStarted(found.id, draft.requestId); onboardingReplySaved(found.id, draft.requestId)
        }
      }
      if (saved && found.comments.some(comment => comment.requestId === `${draft.requestId}-star`) &&
        (!draft.additionalStarId || found.comments.some(comment => comment.requestId === `${draft.requestId}-extra`))) setDraft(fresh())
    }).catch((cause: unknown) => {
      if (!alive) return
      if ((cause as { status?: number })?.status === 404) setLoad('unavailable')
      else if (!directReply || reloadToken) setLoad('error')
    })
    return () => { alive = false }
    // The current draft is compared once when opening/reloading this post.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId, threadKey, reloadToken, starIds, directReply])
  const commentPromise = nav.params.commentPromise as Promise<Post | null> | undefined
  useEffect(() => {
    if (guest || load !== 'ready' || !commentPromise) return
    let active = true
    void commentPromise.then(saved => {
      if (active && saved) setPost(current => current ? { ...current, comments: [...current.comments, ...saved.comments.filter(comment => !current.comments.some(existing => existing.id === comment.id))] } : saved)
    })
    return () => { active = false }
  }, [commentPromise, load, threadKey])
  const initialReplyFocused = useRef('')
  useEffect(() => {
    if (guest || !nav.params.focusReply || load !== 'ready' || !post || initialReplyFocused.current === threadKey) return
    const target = post.comments.find(comment => (!directReply || comment.id === directReply) && comment.star && !comment.hidden && stars.some(star => `Star_${star.id}` === comment.authorId))
    if (!target) return
    initialReplyFocused.current = threadKey
    if (!directReply) setDraft(current => current.commentId || current.submitted ? current : { ...current, commentId: target.id, requestId: crypto.randomUUID() })
    requestAnimationFrame(() => {
      replyInput.current?.focus({ preventScroll: !!directReply })
      if (directReply) document.getElementById(`reply-comment-${target.id}`)?.scrollIntoView({ block: 'center' })
    })
  }, [post, load, threadKey, nav.params.focusReply, directReply])
  const postAuthor = stars.find(star => `Star_${star.id}` === post?.authorId)
  const isStarComment = (comment?: CommentT) => !!comment?.star && !comment.hidden && stars.some(star => `Star_${star.id}` === comment.authorId)
  const target = post?.comments.find(comment => comment.id === draft.commentId)
  useEffect(() => {
    if (guest || load !== 'ready' || !post || !onboarding?.postId || !['reaction', 'reply'].includes(onboarding.phase)) return
    if ((post.id === (onboarding.conversationPostId ?? onboarding.postId) && (post.comments.some(isStarComment) || postAuthor)) && (onboarding.phase !== 'reply' || (onboarding.conversationPostId ?? onboarding.postId) !== post.id)) updateGameOnboarding({ phase: 'reply', conversationPostId: post.id, replyRequestId: undefined })
  }, [load, post, onboarding?.phase, onboarding?.postId, onboarding?.conversationPostId])
  const targetAvailable = draft.commentId === null ? !!postAuthor : isStarComment(target)
  const recipient = draft.commentId === null ? postAuthor?.name : target?.author
  const sendDisabled = sending || !targetAvailable || !draft.text.trim() || (player.postsLeft < 1 && !draft.submitted)
  const edit = (change: Partial<Pick<ReplyDraft, 'text' | 'commentId'>>) => {
    setDraft(current => {
      const next = { ...current, ...change }
      return next.text === current.text && next.commentId === current.commentId
        ? current : { ...next, requestId: guest ? current.requestId : crypto.randomUUID(), submitted: false, additionalStarId: undefined }
    })
    if (guest && change.text !== undefined) guest.editReply(change.text)
    setReplyError('')
  }
  const send = async () => {
    if (!post || !targetAvailable || !draft.text.trim() || sending) return
    if (guest) { guest.signUp(); return }
    const { player: livePlayer, patch, refresh } = store
    if (!livePlayer) return
    const dailyTasks = dailyTaskBaseline(livePlayer).tasks
    const commentsPending = dailyTasks.some(task => task.type === 'comments' && !task.done)
    const starTask = dailyTasks.find(task => task.type === 'starComment' && !task.done)
    let starSaved = false
    let commentingProgress: ReturnType<typeof refresh> | undefined
    if (player.postsLeft < 1 && !draft.submitted) { setReplyError('Энергия закончилась. До восстановления смотри таймер в шапке.'); return }
    const ctrl = new AbortController()
    controller.current = ctrl
    const key = threadKey
    let playerSaved = false
    tap('reply_send')
    onboardingReplyStarted(post.id, draft.requestId)
    setSending(true); setReplyError(''); setTypingName(null); setDraft(current => ({ ...current, submitted: true }))
    try {
      const starAuthorId = draft.commentId === null ? postAuthor?.id : target?.authorId
      if (!starAuthorId) throw new Error('Star is unavailable')
      const event = await api.reply(post.id, draft.commentId, draft.requestId, draft.text, `Star_${starAuthorId.replace(/^Star_/, '')}`, { signal: ctrl.signal,
        additionalStarId: draft.additionalStarId,
        onAdditionalStar: starId => {
          if (!ctrl.signal.aborted && activeKey.current === key)
            setDraft(current => current.requestId === draft.requestId ? { ...current, additionalStarId: starId ?? undefined } : current)
        },
        onSaved: saved => {
          if (ctrl.signal.aborted || activeKey.current !== key) return
          if (!playerSaved && saved.post.comments.some(comment => comment.requestId === draft.requestId)) {
            playerSaved = true
            onboardingReplySaved(post.id, draft.requestId)
            if (commentsPending) commentingProgress = refresh()
          }
          if (!starSaved && starTask?.starId && !post.repostId &&
            post.authorId === `Player_${player.id.replaceAll('-', '')}` &&
            saved.post.comments.some(comment => comment.authorId === `Star_${starTask.starId}` &&
              (comment.requestId === `${draft.requestId}-star` || comment.requestId === `${draft.requestId}-extra`))) {
            starSaved = true
            if (commentingProgress) void commentingProgress.then(refresh)
            else void refresh()
          }
          const { postId: id, ...detail } = saved.post
          setPost(current => ({ ...detail, id, likes: current?.likes ?? detail.likes, likedBy: current?.likedBy ?? detail.likedBy })); patch({ subs: saved.subscribers, postsLeft: saved.energyLeft })
        },
        onTyping: authorId => {
          if (ctrl.signal.aborted || activeKey.current !== key) return
          setTypingName(authorId ? stars.find(star => `Star_${star.id}` === authorId)?.name ?? recipient ?? 'Звезда' : null)
        } })
      if (ctrl.signal.aborted || activeKey.current !== key) return
      if (event.post.comments.some(comment => comment.requestId === draft.requestId)) onboardingReplySaved(post.id, draft.requestId)
      const { postId: id, ...detail } = event.post
      setPost(current => ({ ...detail, id, likes: current?.likes ?? detail.likes, likedBy: current?.likedBy ?? detail.likedBy })); patch({ subs: event.subscribers, postsLeft: event.energyLeft })
      setDraft(fresh()); setTypingName(null)
      try { localStorage.removeItem(key) } catch { /* optional storage */ }
    } catch (cause) {
      if (ctrl.signal.aborted || activeKey.current !== key) return
      const status = (cause as { status?: number })?.status
      track('onboarding_step', { step: playerSaved ? 'reply_reaction_result' : 'reply_save', ok: false, kind: status ? String(status) : 'unconfirmed' })
      setReplyError(playerSaved && cause instanceof Error && cause.name === 'unsafe_generated_content'
        ? 'Комментарий сохранён. Ответ звезды не прошёл проверку 14+.'
        : playerSaved ? 'Комментарий сохранён. Ответ звезды пока не появился. Попробуй снова.'
          : status === 409 ? 'Комментарий пока не сохранён. Проверь энергию и попробуй снова.'
            : status === 422 ? 'Так не получится, попробуй по-другому.'
              : 'Не удалось подтвердить комментарий. Попробуй снова: сохранённый комментарий не расходует энергию повторно.')
      setTypingName(null)
    } finally {
      if (!ctrl.signal.aborted && activeKey.current === key) setSending(false)
      if (controller.current === ctrl) controller.current = null
    }
  }
  const tutorialKey = `reki:thread-help:${player.id}`
  const [showHelp, setShowHelp] = useState(() => { if (guest) return false; try { return localStorage.getItem(tutorialKey) !== 'seen' } catch { return true } })
  const dismissHelp = () => { setShowHelp(false); try { localStorage.setItem(tutorialKey, 'seen') } catch { /* memory fallback */ } }
  const focusReply = (id: string) => { tap('reply_select_hero'); edit({ commentId: id }); requestAnimationFrame(() => replyInput.current?.focus()) }
  const fromFeed = nav.params.returnTo === 'feed' || (!nav.params.returnTo && !!postAuthor)
  const fromMarked = nav.params.returnTo === 'marked'
  const goBack = () => { if (guest) nav.replace('03-5_stage'); else if (nav.params.returnTo && nav.canBack) nav.back(); else if (fromMarked) nav.replace('05-5_collection', { profileTab: 'marked' }); else nav.replace(fromFeed ? '03-3_feed' : '03-5_stage') }
  const removePost = async () => {
    if (!post || deleting) return
    setDeleting(true); setDeleteError('')
    try { await api.deletePost(post.id); nav.reset(fromMarked ? '05-5_collection' : fromFeed ? '03-3_feed' : '03-5_stage', fromMarked ? { profileTab: 'marked' } : {}) }
    catch { setDeleteError('Не получилось удалить пост. Попробуй ещё раз.'); setDeleting(false) }
  }
  if (!guest && (load !== 'ready' || loadedKey !== threadKey)) return (
    <div className="screen no-tab"><TopBar onBack={goBack} title="Реакции" /><div className="pad"><div className="card" role="status">
      {load === 'loading' && <span className="small muted">Загружаем пост…</span>}
      {load === 'error' && <><div>Не получилось открыть пост.</div><Button onClick={() => setReloadToken(value => value + 1)}>Попробовать снова</Button></>}
      {load === 'unavailable' && <div>Этот пост больше не доступен.</div>}
    </div></div></div>
  )
  const shownPost = guest?.post ?? post
  if (!shownPost) return null
  const replySending = guest ? guest.replySubmitted && !guest.replyDone : sending
  const activeTypingName = guest ? replySending ? guest.speaker : null : typingName
  const ordered: CommentT[] = []
  const visited = new Set<string>()
  const append = (comment: CommentT) => {
    if (visited.has(comment.id)) return
    visited.add(comment.id); ordered.push(comment)
    shownPost.comments.filter(child => child.parentCommentId === comment.id).forEach(append)
  }
  shownPost.comments.filter(comment => !comment.parentCommentId).forEach(append)
  shownPost.comments.forEach(append)
  return (
    <div ref={threadRoot} className="screen no-tab thread-screen game-columns">
      <TopBar title="Реакции" rightPlain right={<div className="thread-header-actions">
        {guest ? <>
          <EnergyBadge value={player.postsLeft} />
          <span className="crystal-button thread-crystal-count" role="status" aria-label={`Кристаллы в демо: ${guest.crystals}`}>💎 {guest.crystals}</span>
        </> : store.player && <Resources player={store.player} />}
        {!guest?.replySubmitted && <button className="thread-exit" onClick={goBack}>{fromMarked ? 'К отметкам →' : fromFeed ? 'В ленту →' : 'В канал →'}</button>}
      </div>} />
      <WorldContext world={player.world} />
      <div className="pad">
        {typeof nav.params.guestImportNotice === 'string' && <div className="card" role="status">{nav.params.guestImportNotice}</div>}
        <div className="card" style={{ marginBottom: 12 }}>{shownPost.text}{!guest && <QuotedPost repostId={shownPost.repostId} />}{!guest && <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}><div className="post-action-group"><PostLikeAction key={threadKey} postId={shownPost.id} likes={shownPost.likes} likedBy={shownPost.likedBy} onSaved={saved => setPost(current => current ? { ...current, likes: saved.likes, likedBy: saved.likedBy } : current)} />{!shownPost.repostId && <RepostAction postId={shownPost.id} />}</div>{shownPost.authorId === `Player_${player.id.replaceAll('-', '')}` && <div className="thread-own-post-actions">
          <button type="button" className="text-button" onClick={() => nav.push('02-7_share', { post: shownPost })}>Поделиться</button>
          <button type="button" className="delete-trigger" aria-label="Удалить пост" disabled={deleting} onClick={() => { setDeleteError(''); setConfirmDelete(true) }} style={{ background: 'none', fontSize: 20 }}>🧺</button>
        </div>}</div>}</div>
        {showHelp && !onboarding && !directReply && <div className="thread-help"><span className="thread-help-icon">💬</span><div><b>{postAuthor ? 'Обсуди пост с автором' : 'Герой ждёт ответа'}</b><p>{postAuthor ? 'Напиши комментарий к посту или нажми «Ответить» под репликой.' : 'Нажми «Ответить» под репликой и продолжи историю.'}</p><span className="small muted">{postAuthor ? 'Комментарий' : 'Ответ'} · 1 энергия</span></div><button aria-label="Скрыть подсказку" onClick={dismissHelp}>×</button></div>}
        {(!showHelp || !!onboarding || directReply) && <div className="small muted" style={{ marginBottom: 16 }}>{postAuthor ? 'Комментарий' : 'Ответ'} · 1 энергия</div>}
        {ordered.map(comment => {
          const focused = draft.commentId === comment.id
          const continuation = focused && isStarComment(comment) && !shownPost.comments.some(child => child.me && child.parentCommentId === comment.id) ? continuationHint(comment.text, customWorld) : ''
          return <div key={comment.id} id={`reply-comment-${comment.id}`} style={{ marginLeft: Math.min(comment.depth ?? 0, 2) * 14 }}>
            <Comment seed={comment.avatar} avatarStyle={guest?.world.avatarStyle} name={comment.author} handle={comment.star ? heroHandle(comment.handle) : comment.role ?? comment.handle} text={comment.hidden ? 'Комментарий скрыт' : comment.text} star={comment.star} me={comment.me} />
            {continuation && <p className="small muted world-reply-hint thread-world-hint"><b>Как продолжить</b> {continuation}</p>}
            {!!comment.reactions?.length && <div className="small" style={{ margin: '-6px 0 12px 44px' }}>{comment.reactions.map(reaction => {
              const star = stars.find(item => `Star_${item.id}` === reaction.authorId)
              const name = star?.name ?? (heroHandle(reaction.author) ? reaction.author : '')
              return <span key={`${reaction.authorId}:${reaction.emoji}`} title={star ? [name, heroHandle(star.avatarSeed)].filter(Boolean).join(' · ') : name} className="react">{reaction.emoji} {name}</span>
            })}</div>}
            {!guest?.replySubmitted && isStarComment(comment) && <button data-game-onboarding-post={!targetAvailable ? shownPost.id : undefined} className="small" disabled={sending} onClick={() => focusReply(comment.id)} style={{ display: 'block', margin: '-8px 0 12px 44px', background: 'none', border: 'none', color: focused ? 'var(--accent)' : 'var(--lilac)' }}>{focused ? 'Отвечаешь этому комментарию' : `Ответить герою ${comment.author}`}</button>}
          </div>
        })}
        {activeTypingName && <div className="card" role="status" aria-live="polite"><div className="small muted">{activeTypingName} печатает...</div><div className="live-current" aria-hidden="true"><span /></div></div>}
        {targetAvailable && !guest?.replySubmitted && <div className="small muted" style={{ marginBottom: 8 }}>{draft.commentId === null ? 'Комментарий к посту' : 'Отвечаешь'}: {recipient}</div>}
        {postAuthor && draft.commentId !== null && <button disabled={sending} onClick={() => { edit({ commentId: null }); requestAnimationFrame(() => replyInput.current?.focus()) }} style={{ background: 'none', border: 'none', color: 'var(--lilac)', marginBottom: 8 }}>К посту</button>}
        {draft.commentId && !targetAvailable && <div className="small muted" role="status" style={{ marginBottom: 8 }}>Этому аккаунту больше нельзя ответить. Выбери другой комментарий — текст ответа сохранён.</div>}
        {replyError && <div className="small" role="alert" style={{ color: 'var(--accent)', marginBottom: 12 }}>{replyError}</div>}
        {!guest && !gameOnboardingActive(onboarding) && <Button secondary disabled={sending} onClick={() => { tap('thread_open_next_post'); nav.replace('02-1_compose') }}>Написать следующий пост</Button>}
      </div>
      {confirmDelete && <Sheet onClose={() => { if (!deleting) setConfirmDelete(false) }}>
        <h2>Удалить пост?</h2>
        <p style={{ margin: '8px 0 16px' }}>Пост и все комментарии будут удалены. Отменить это действие нельзя.</p>
        {deleteError && <p role="alert" style={{ color: 'var(--warn)', marginBottom: 12 }}>{deleteError}</p>}
        <Button disabled={deleting} onClick={removePost} style={{ marginBottom: 8, background: 'transparent', border: '2px solid #F06473', color: '#F06473' }}>{deleting ? 'Удаляем…' : 'Удалить пост'}</Button>
        <Button secondary disabled={deleting} onClick={() => setConfirmDelete(false)}>Отмена</Button>
      </Sheet>}
      {!guest?.replySubmitted && <div className="bottom-cta thread-reply" data-game-onboarding-post={targetAvailable ? shownPost.id : undefined}>
        {guest?.hint}
        <div className="card thread-reply-field"><textarea ref={replyInput} id="thread-reply-input" className="thread-reply-input" rows={1} aria-label="Текст ответа" value={draft.text} onChange={event => edit({ text: event.target.value })} onKeyDown={event => submitOnDesktopEnter(event, sendDisabled ? undefined : send)} placeholder={targetAvailable ? (draft.commentId === null ? 'Комментарий · 1 энергия' : 'Ответ · 1 энергия') : 'Выбери комментарий звезды'} maxLength={1000} disabled={!targetAvailable || sending} /></div>
        {guest ? <Button onClick={guest.signUp}>{guestSignupLabel}</Button> :
          <button className="card thread-reply-send" onClick={send} disabled={sendDisabled} style={{ padding: '14px 18px', background: 'var(--grad)', border: 'none' }} aria-label={draft.submitted ? 'Повторить ответ' : 'Отправить за 1 энергию'}>➤</button>}
      </div>}
    </div>
  )
}

// 02-7: «Отправить в чат» через нативный шеринг Telegram или в сторис. Чаты игрока мы не видим.
function Share() {
  const nav = useNav()
  const player = usePlayer()
  const { link, error: linkError, retry } = useReferralLink()
  const post = (nav.params.post as Post | undefined) ?? firstPost
  const text = `${post.text}\n\nМой пост в Реках 🌊`
  const [shareError, setShareError] = useState('')
  const toChat = async () => {
    if (!link) return
    track('share', { to: 'chat' }); setShareError('')
    try { if (inTelegram) shareURL.ifAvailable(link, text); else if (navigator.share) await navigator.share({ title: 'Реки', text, url: link }); else window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer') }
    catch (cause) { if (!(cause instanceof DOMException && cause.name === 'AbortError')) setShareError('Не получилось открыть отправку. Попробуй ещё раз.') }
  }
  // Публичную картинку 9:16 Telegram загружает без заголовков авторизации.
  const storyCardUrl = new URL(`${apiBaseUrl ?? ''}/cards/story/${encodeURIComponent(player.id)}/${encodeURIComponent(post.id)}.png`, location.origin).toString()
  const toStory = () => { if (!link) return; track('share', { to: 'story' }); if (inTelegram) shareStory.ifAvailable(storyCardUrl, { text, widgetLink: { url: link, name: 'Играть' } }) }
  const shareLabel = inTelegram || !navigator.share ? 'Отправить в Telegram' : 'Поделиться постом'
  return <div className="screen no-tab share-screen">
    <TopBar onBack={nav.back} title="Поделиться постом" />
    <div className="pad share-content">
      <article className="share-post-preview" aria-label="Превью поста">
        <header className="share-post-author">
          <Avatar seed={player.handle} world={player.world} avatarStyle={player.avatarStyle} size={40} />
          <div><strong>{player.name}</strong><p className="small muted">{worldOf(player.world).title}</p></div>
        </header>
        <p className="share-post-text">{post.text}</p>
        <p className="small muted">Просмотры {fmt(post.views)}</p>
      </article>
      <section className="share-controls" aria-label="Отправка поста">
        {link ? <>
          <p className="small muted">К посту добавится твоя ссылка-приглашение в игру.</p>
          <div className="share-buttons">
            <Button onClick={() => void toChat()}>{shareLabel}</Button>
            {inTelegram && shareStory.isAvailable() && <Button secondary onClick={toStory}>В сторис</Button>}
          </div>
        </> : linkError ? <>
          <p role="alert">Не удалось получить ссылку-приглашение.</p>
          <Button secondary onClick={retry}>Попробовать снова</Button>
        </> : <p className="small muted" role="status">Готовим ссылку-приглашение…</p>}
        {shareError && <p className="small" role="alert">{shareError}</p>}
      </section>
    </div>
  </div>
}

register({
  '02-1_compose': { component: Compose, title: 'Новый пост' },
  '02-2_live': { component: Live, title: 'Живая реакция' },
  '02-2b_publish_error': { component: PublishError, title: 'Ошибка публикации' },
  '02-3_result': { component: Result, title: 'Итог поста' },
  '02-4_flop': { component: Flop, title: 'Провал' },
  '02-5_viral': { component: Viral, title: 'Залёт' },
  '02-6_thread': { component: Thread, title: 'Тред' },
  '02-7_share': { component: Share, title: 'Поделиться' },
}, { '02-2_live': 0 })
