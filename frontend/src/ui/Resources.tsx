import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { api, ApiError } from '../api/client'
import type { BoosterStock, Player, UsedBooster } from '../api/types'
import { acknowledgeCrystalShopOnboarding, useGameOnboarding } from '../app/GameOnboardingState'
import { useNav } from '../app/nav'
import { trackInviteAction, tap } from '../app/analytics'
import { useStore } from '../app/store'
import { Button, Sheet } from '.'
import { InviteShareButton } from './InviteShareButton'

export function ResourcesWithInvite({ player }: { player: Player }) {
  const nav = useNav()
  return <div className="resource-actions">
    <div className="resource-invite">
      <InviteShareButton label="Позвать друга" onClick={() => { trackInviteAction('invite_opened'); nav.push('04-3_invite') }} />
    </div>
    <Resources player={player} />
  </div>
}

function useEnergyTime(nextEnergyAtUtc?: string | null) {
  const timestamp = nextEnergyAtUtc ? Date.parse(nextEnergyAtUtc) : NaN
  const next = Number.isFinite(timestamp) ? timestamp : null
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (next === null) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [next])
  return { next, seconds: next === null ? null : Math.max(0, Math.ceil((next - now) / 1000)) }
}

function formatEnergyTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function EnergyCountdown({ player }: { player: Player }) {
  const { seconds } = useEnergyTime(player.energyWallet?.nextEnergyAtUtc)
  if (player.postsLeft > 0) return <p className="muted">Энергия восстановилась.</p>
  if (seconds === null) return <p className="muted">Энергия восстанавливается по одной каждые 10 минут.</p>
  if (seconds === 0) return <p className="muted">Энергия скоро обновится.</p>
  return <div className="energy-countdown" role="timer" aria-live="off">
    <span className="energy-countdown-icon" aria-hidden="true">⚡</span>
    <div><strong>{formatEnergyTime(seconds)}</strong><small>До следующей единицы энергии</small></div>
  </div>
}

export function Resources({ player, spentBooster }: { player: Player; spentBooster?: UsedBooster }) {
  const { refresh } = useStore()
  const wallet = player.energyWallet
  const { next, seconds } = useEnergyTime(wallet?.nextEnergyAtUtc)
  useEffect(() => {
    if (next === null) return
    let cancelled = false
    let timer: number
    const check = async () => {
      const updated = await refresh()
      if (cancelled || (updated && Date.parse(updated.energyWallet?.nextEnergyAtUtc ?? '') !== next)) return
      // The server can update the wallet up to two minutes after the timestamp.
      if (Date.now() < next + 120_000) timer = window.setTimeout(check, 15_000)
    }
    timer = window.setTimeout(check, Math.max(0, next - Date.now()) + 500)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [next, refresh])
  return <div className="resources">
    <div className="energy-resource"><span className="energy-ring" style={{ background: `conic-gradient(var(--gift) ${Math.min(100, Math.max(0, player.postsLeft / (wallet?.cap ?? 10) * 100))}%, var(--line) 0)` }}><span aria-label={`Осталось ${player.postsLeft} энергии`}>⚡{player.postsLeft}</span></span>{seconds !== null && <span className="energy-timer" aria-label="До восстановления энергии">{seconds === 0 ? '…' : formatEnergyTime(seconds)}</span>}</div>
    {wallet && <CrystalShop key={player.id} playerId={player.id} wallet={wallet} stock={player.boosterStock} spentBooster={spentBooster} />}
  </div>
}

const boosterCost = 6
const packPurchased = 'Куплено. Добавили по 3 карты каждого типа.'
type ShopAction = 'energy' | 'booster' | 'refresh'
type ShopView = 'shop' | 'stock'
type PurchaseRecovery = 'purchase-confirmed' | 'purchase-unknown'
type ShopNotice = { text: string; refresh?: PurchaseRecovery }

export function BoosterOfferShop({ player, kind, onOpenChange, onPurchased }: {
  player: Player; kind: UsedBooster; onOpenChange: (open: boolean) => void; onPurchased: () => void
}) {
  const wallet = player.energyWallet
  return wallet ? <CrystalShop playerId={player.id} wallet={wallet} stock={player.boosterStock} offer={kind} onOpenChange={onOpenChange} onPurchased={onPurchased} /> : null
}

function CrystalShop({ playerId, wallet, stock, spentBooster, offer, onOpenChange, onPurchased }: {
  playerId: string; wallet: NonNullable<Player['energyWallet']>; stock?: BoosterStock; spentBooster?: UsedBooster;
  offer?: UsedBooster; onOpenChange?: (open: boolean) => void; onPurchased?: () => void
}) {
  const { patch, refresh } = useStore()
  const learning = useGameOnboarding()?.crystalShopIntroPending === true
  const [view, setView] = useState<ShopView | null>(null)
  const [busy, setBusy] = useState<ShopAction | null>(null)
  const [notice, setNotice] = useState<ShopNotice | null>(null)
  const [boughtPack, setBoughtPack] = useState(false)
  const pending = useRef(false)
  const shopSource = useRef<'header' | 'inventory' | 'post_result'>('header')
  const trigger = useRef<HTMLButtonElement | null>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const quote = wallet.exchangeQuote
  const open = view !== null
  const showingStock = view === 'stock'
  const total = stock && stock.viralCharges + stock.flopGuardCharges
  const buyLabel = total || boughtPack ? 'Купить ещё за' : 'Купить за'

  useEffect(() => {
    if (!open) return
    const button = trigger.current
    dialog.current?.focus()
    return () => button?.focus()
  }, [open])

  const reconcileWallet = useCallback(async (recovery: PurchaseRecovery) => {
    if (api.playerId() !== playerId) return
    const latest = await refresh()
    if (api.playerId() !== playerId) return
    if (latest?.id !== playerId || !latest.energyWallet) {
      setNotice({
        text: recovery === 'purchase-confirmed'
          ? `${packPurchased} Сверим баланс автоматически.`
          : 'Покупка пока не подтверждена. Проверим баланс автоматически.',
        refresh: recovery,
      })
      return
    }
    setNotice({
      text: recovery === 'purchase-confirmed'
        ? packPurchased
        : 'Покупка не подтверждена. Баланс обновлён.',
    })
  }, [playerId, refresh])

  useEffect(() => {
    const recovery = notice?.refresh
    if (!open || busy || !recovery) return
    const timer = window.setTimeout(() => { void reconcileWallet(recovery) }, 5000)
    return () => window.clearTimeout(timer)
  }, [open, busy, notice, reconcileWallet])

  function openView(next: ShopView, button: HTMLButtonElement) {
    trigger.current = button
    shopSource.current = offer ? 'post_result' : 'header'
    tap(next === 'shop' ? 'crystal_shop_open' : 'booster_stock_open', { to: shopSource.current })
    if (!notice?.refresh) setNotice(null)
    setView(next)
    onOpenChange?.(true)
  }
  function switchView(next: ShopView) {
    if (pending.current) return
    dialog.current?.focus()
    if (!offer && next === 'shop') shopSource.current = 'inventory'
    tap(next === 'shop' ? 'crystal_shop_open' : 'booster_stock_open', { to: offer ? 'post_result' : next === 'shop' ? 'inventory' : 'shop' })
    setView(next)
  }
  const close = () => {
    if (pending.current) return
    setView(null)
    onOpenChange?.(false)
  }
  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.stopPropagation(); close(); return }
    if (event.key !== 'Tab') return
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const first = buttons[0]
    const last = buttons.at(-1)
    if (!first || (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) ||
      (!event.shiftKey && document.activeElement === last)) {
      event.preventDefault()
      const target = (event.shiftKey ? last : first) ?? event.currentTarget
      target.focus()
    }
  }
  function start(action: ShopAction) {
    if (pending.current || api.playerId() !== playerId) return false
    pending.current = true
    setBusy(action)
    return true
  }
  function finish() {
    pending.current = false
    setBusy(null)
  }
  async function exchange() {
    if (!quote.available || notice?.refresh || !start('energy')) return
    tap('energy_exchange_click', { to: shopSource.current })
    setNotice(null)
    try {
      const result = await api.exchangeEnergy()
      if (api.playerId() !== playerId) return
      if (result.wallet) patch({ energyWallet: result.wallet, postsLeft: result.wallet.amount })
      setNotice({ text: result.exchanged ? 'Энергия пополнена.' : 'Обмен сейчас недоступен.' })
    } catch { setNotice({ text: 'Не получилось обменять кристаллы. Проверь подключение и попробуй ещё раз.' }) }
    finally { finish() }
  }
  async function buyBooster() {
    if (wallet.crystals < boosterCost || notice?.refresh || !start('booster')) return
    tap('booster_pack_buy_click', { to: shopSource.current, kind: offer ?? 'pack' })
    setNotice(null)
    try {
      let recovery: PurchaseRecovery = 'purchase-unknown'
      try {
        const bought = await api.buyBoosterPack()
        if (api.playerId() !== playerId) return
        if (bought === false) {
          setNotice({ text: 'Для бустер-пака не хватает кристаллов.' })
          return
        }
        if (bought === true) {
          recovery = 'purchase-confirmed'
          setBoughtPack(true)
          onPurchased?.()
          tap('booster_pack_buy_confirmed', { to: shopSource.current, kind: offer ?? 'pack' })
        }
      } catch (cause) {
        if (api.playerId() !== playerId) return
        if (cause instanceof ApiError && cause.status === 404) {
          setNotice({ text: 'Бустер-пак пока недоступен.' })
          return
        }
      }

      setBusy('refresh')
      setNotice({ text: recovery === 'purchase-confirmed' ? packPurchased : 'Сверяем баланс…' })
      await reconcileWallet(recovery)
    } finally { finish() }
  }
  return <>
    {offer ? <button type="button" className="btn booster-offer-action" aria-haspopup="dialog" onClick={event => {
      tap('booster_offer_click', { kind: offer })
      openView('shop', event.currentTarget)
    }}>Взять бонус <span>{boosterCost} 💎 <span aria-hidden="true">›</span></span></button> : <>
    <button type="button" className="energy-badge crystal-button" data-onboarding-crystal-counter data-crystal-shop-trigger
      onClick={event => openView('shop', event.currentTarget)} aria-label={`Кристаллы: ${wallet.crystals}. Открыть магазин`} aria-haspopup="dialog">
      <span className="onboarding-crystal-icon" aria-hidden="true">💎</span>
      <span className="onboarding-crystal-balance" aria-hidden="true">{wallet.crystals}</span>
    </button>
    <button type="button" className="energy-badge booster-button" data-spent-booster={spentBooster} onClick={event => openView('stock', event.currentTarget)}
      aria-label={total === undefined ? 'Открыть запас бустеров' : `Бустеры в запасе: ${total}. Открыть запас`} aria-haspopup="dialog">
      <span aria-hidden="true">✦{total !== undefined && ` ${total}`}</span>
      {spentBooster && <span className="booster-spent" aria-hidden="true">−1</span>}
    </button>
    </>}
    {open && createPortal(<Sheet onClose={close}>
      <div className={`crystal-shop${showingStock ? ' booster-stock' : ''}`} ref={dialog} data-crystal-shop role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={handleKeys}>
        <div className="crystal-shop-head">
          <h2 id={titleId}>{showingStock ? 'Запас бустеров' : 'Магазин кристаллов'}</h2>
          <div className="crystal-shop-head-actions">
            {!showingStock && <output className="energy-badge" aria-label="Баланс кристаллов">💎 {wallet.crystals}</output>}
            <button type="button" className="chip" disabled={!!busy} onClick={() => switchView(showingStock ? 'shop' : 'stock')}>
              <span aria-hidden="true">{showingStock ? '💎 ' : '✦ '}</span>{showingStock ? 'В магазин' : 'Мои бустеры'}
            </button>
          </div>
        </div>
        {showingStock ? <section className="booster-inventory" aria-label="Карты">
          <ul className="booster-stock-list">
            <li className="booster-card booster-card--viral">
              <div className="booster-card-art" aria-hidden="true"><span>↗</span></div>
              <div className="booster-card-copy">
                <h3>Виральные карты</h3>
                <p>Обычный пост залетит.</p>
              </div>
              {stock && <span className="booster-card-count" aria-label={`В запасе ${stock.viralCharges}`}>{stock.viralCharges}</span>}
            </li>
            <li className="booster-card booster-card--guard">
              <div className="booster-card-art" aria-hidden="true"><span>✦</span></div>
              <div className="booster-card-copy">
                <h3>Флоп-гарды</h3>
                <p>При провале дают прирост вместо отписок и больше просмотров.</p>
              </div>
              {stock && <span className="booster-card-count" aria-label={`В запасе ${stock.flopGuardCharges}`}>{stock.flopGuardCharges}</span>}
            </li>
          </ul>
          <p className="small muted booster-stock-note">Карты срабатывают сами. Репосты, цитаты и естественные залёты сохраняют запас.</p>
          {!stock && <p className="small muted">Остаток карт пока недоступен.</p>}
        </section> : <>
          <section className="crystal-shop-item">
            <h3><span aria-hidden="true">⚡</span> Энергия</h3>
            <p>Пополняет энергию до {quote.targetEnergy}.</p>
            {!quote.available && <p className="small muted">{quote.unavailableReason === 'energy_full' ? 'Энергия уже полная.' : 'Не хватает кристаллов для обмена.'}</p>}
            <Button secondary disabled={!!busy || !!notice?.refresh || !quote.available} onClick={exchange}>{busy === 'energy' ? 'Обмениваем…' : `Обменять за ${quote.crystalCost} 💎`}</Button>
          </section>
          <section className="crystal-shop-item crystal-shop-booster">
            <h3><span aria-hidden="true">✦</span> Бустер-пак</h3>
            <ul className="crystal-shop-pack">
              <li><b>3 виральные карты</b><span>Обычный пост залетит.</span></li>
              <li><b>3 флоп-гарда</b><span>Провал даст прирост вместо отписок и +5 просмотров.</span></li>
            </ul>
            <p className="small muted">Подходящая карта спишется сама.</p>
            {wallet.crystals < boosterCost && <p className="small muted">Не хватает кристаллов.</p>}
            <Button disabled={!!busy || !!notice?.refresh || wallet.crystals < boosterCost} onClick={buyBooster}>{busy === 'booster' ? 'Покупаем…' : `${buyLabel} ${boosterCost} 💎`}</Button>
          </section>
          {notice && <p className="crystal-shop-status small" role="status">{notice.text}</p>}
        </>}
        <button type="button" className="text-button crystal-shop-close" disabled={!!busy} onClick={() => {
          if (!showingStock && learning && !pending.current) acknowledgeCrystalShopOnboarding()
          close()
        }}>{!showingStock && learning ? 'Понятно' : 'Закрыть'}</button>
      </div>
    </Sheet>, document.body)}
  </>
}
