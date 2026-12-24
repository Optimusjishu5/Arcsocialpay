import { prefetchView } from './lazyViews'
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  LayoutDashboard, MessageSquare, DollarSign, Compass, Bell, User, Moon, Sun, Activity, Settings, ArrowLeftRight, Waypoints, Ellipsis, BarChart3,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ConnectKitButton } from 'connectkit'
import { useArcAccount } from '../hooks/useArcWallet'
import { useTheme, useStoreSelector, appStore } from '../store/appStore'
import { useSettings } from '../hooks/useSettings'
import { Avatar } from './ui/Avatar'
import { NetworkBadge } from './ui/NetworkBadge'
import { DisconnectButton, WalletPill } from './ui/WalletPill'
import { GradientIcon, TONES, type Tone } from './dashboard/ui'
import type { NavView } from '../types/index'

interface Props {
  current: NavView
  onNavigate: (view: NavView) => void
}

const NAV_ITEMS: { id: NavView; label: string; icon: LucideIcon; tone: Tone }[] = [
  { id: 'home', label: 'Home', icon: LayoutDashboard, tone: 'blue' },
  { id: 'messages', label: 'Messages', icon: MessageSquare, tone: 'violet' },
  { id: 'pay', label: 'Pay', icon: DollarSign, tone: 'green' },
  { id: 'swap', label: 'Swap', icon: ArrowLeftRight, tone: 'indigo' },
  { id: 'bridge', label: 'Bridge', icon: Waypoints, tone: 'amber' },
  { id: 'explore', label: 'Explore', icon: Compass, tone: 'rose' },
  { id: 'activity', label: 'Activity', icon: Activity, tone: 'teal' },
  { id: 'notifications', label: 'Alerts', icon: Bell, tone: 'pink' },
  { id: 'profile', label: 'Profile', icon: User, tone: 'blue' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, tone: 'indigo' },
  { id: 'settings', label: 'Settings', icon: Settings, tone: 'indigo' },
]

/** Sidebar sections. The order and the screens are the same as before; they are only grouped under short headings. */
const NAV_GROUPS: { heading: string; ids: NavView[] }[] = [
  { heading: 'Menu', ids: ['home', 'pay', 'swap', 'bridge', 'activity'] },
  { heading: 'Social', ids: ['messages', 'explore', 'notifications', 'profile'] },
  { heading: 'More', ids: ['analytics', 'settings'] },
]

// ── Desktop Sidebar ────────────────────────────────────────────────────────

export function DesktopNav({ current, onNavigate }: Props) {
  const { theme, setTheme } = useTheme()
  const notifications = useStoreSelector((s) => s.notifications)
  const { filterNotifications } = useSettings()
  const unread = filterNotifications(notifications).filter((n) => !n.read).length

  return (
    <nav className="hidden md:flex flex-col h-dvh sticky top-0 flex-shrink-0"
      style={{
        width: 'var(--sidebar-w)',
        background: 'var(--surface-strong)',
        borderRight: '1px solid var(--border)',
      }}>
      {/* Logo */}
      <div className="px-5 py-5">
        <span className="inline-flex items-center gap-2.5">
          <img src="/logo-96.png" alt="" width={32} height={32} className="flex-shrink-0 rounded-lg" style={{ width: 32, height: 32 }} />
          <span className="display text-lg font-bold" style={{ color: 'var(--ink)' }}>SocialPay</span>
        </span>
      </div>

      {/* Nav items */}
      <div className="flex-1 px-3 overflow-y-auto">
        {NAV_GROUPS.map((group) => (
          <div key={group.heading} className="mb-4">
            <p className="app-eyebrow px-3 pb-1.5">{group.heading}</p>
            <div className="space-y-0.5">
              {group.ids.map((id) => {
                const item = NAV_ITEMS.find((n) => n.id === id)
                if (!item) return null
                const { label, icon, tone } = item
                const isActive = current === id
                const hasNotif = id === 'notifications' && unread > 0

                return (
                  <button
                    key={id}
                    onClick={() => onNavigate(id)} onPointerEnter={() => prefetchView(id)} onPointerDown={() => prefetchView(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className="flex items-center gap-3 w-full h-11 px-3 rounded-2xl transition-colors relative hover:bg-[color-mix(in_srgb,var(--brand-orange)_6%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                    style={{
                      background: isActive ? 'color-mix(in srgb, var(--brand-orange) 9%, transparent)' : 'transparent',
                      color: isActive ? 'var(--ink)' : 'var(--muted)',
                      fontWeight: isActive ? 600 : 500,
                    }}>
                    <div className="relative">
                      <GradientIcon icon={icon} tone={tone} size={30} />
                      {hasNotif && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-xs font-bold flex items-center justify-center"
                          style={{ background: 'var(--danger)', color: '#fff', fontSize: 9 }}>
                          {unread > 9 ? '9+' : unread}
                        </span>
                      )}
                    </div>
                    <span className="text-sm">{label}</span>
                    {isActive && (
                      <motion.div
                        layoutId="nav-indicator"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-full"
                        style={{ background: 'var(--brand-orange)' }}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom section */}
      <div className="mx-3 mb-4 rounded-[22px] p-3 space-y-2 app-inner-soft">
        <NetworkBadge />

        {/* Theme toggle */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="flex items-center gap-3 w-full h-10 px-2 rounded-xl transition-colors hover:bg-[var(--surface-strong)]"
          style={{ color: 'var(--muted)' }}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          <span className="text-sm font-medium">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>
      </div>
    </nav>
  )
}

// ── Desktop Top Bar ────────────────────────────────────────────────────────

/** Desktop header: where you are on the left, the single wallet button on the right. */
export function DesktopTopBar({ title }: { title?: string }) {
  const { address, isConnected } = useArcAccount()
  return (
    <div className="hidden md:flex items-center justify-between gap-4 px-6 py-3 sticky top-0 z-40"
      style={{ background: 'var(--bar-bg)', borderBottom: '1px solid var(--border)', backdropFilter: 'blur(12px)' }}>
      <p className="text-sm font-medium truncate" style={{ color: 'var(--muted)' }}>
        SocialPay{title && <><span aria-hidden className="mx-2" style={{ color: 'var(--subtle)' }}>/</span><span style={{ color: 'var(--ink)' }}>{title}</span></>}
      </p>
      {isConnected && address ? <WalletPill address={address} /> : <ConnectKitButton />}
    </div>
  )
}

// ── Mobile Bottom Tab Bar ──────────────────────────────────────────────────

// Five tabs stay in the bar; Messages, Explore and the rest open from "More".
const MOBILE_TABS: NavView[] = ['home', 'pay', 'swap', 'bridge', 'activity']
const MORE_ITEMS: NavView[] = ['messages', 'explore', 'notifications', 'profile', 'analytics', 'settings']

export function MobileNav({ current, onNavigate }: Props) {
  const { theme } = useTheme()
  const [moreOpen, setMoreOpen] = useState(false)
  const tabs = MOBILE_TABS.map((id) => NAV_ITEMS.find((n) => n.id === id)).filter((n): n is (typeof NAV_ITEMS)[number] => !!n)
  const moreItems = MORE_ITEMS.map((id) => NAV_ITEMS.find((n) => n.id === id)).filter((n): n is (typeof NAV_ITEMS)[number] => !!n)
  const moreActive = moreOpen || MORE_ITEMS.includes(current)

  useEffect(() => {
    if (!moreOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [moreOpen])

  const go = (id: NavView) => { setMoreOpen(false); onNavigate(id) }
  const tabClass = 'flex flex-col items-center gap-0.5 flex-1 min-w-0 py-1 rounded-xl transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]'

  return (
    <>
      <AnimatePresence>
        {moreOpen && (
          <motion.div
            key="more-sheet"
            className="md:hidden fixed inset-0 z-50 flex items-end"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          >
            <button type="button" aria-label="Close menu" onClick={() => setMoreOpen(false)} className="absolute inset-0" style={{ background: 'rgba(8,20,40,0.45)' }} />
            <motion.div
              role="dialog" aria-label="More"
              initial={{ y: 48, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 48, opacity: 0 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="app-root relative w-full rounded-t-[28px] px-4 pt-3 safe-bottom"
              style={{ background: 'var(--sheet-bg)', borderTop: '1px solid var(--border)', boxShadow: '0 -18px 40px -12px rgba(0,0,0,0.45)', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full" style={{ background: 'var(--border-strong)' }} />
              <p className="text-xs font-semibold uppercase tracking-wider px-1 mb-2" style={{ color: 'var(--subtle)' }}>More</p>
              <div className="grid grid-cols-3 gap-2">
                {moreItems.map(({ id, label, icon, tone }) => (
                  <button
                    key={id}
                    onClick={() => go(id)} onPointerEnter={() => prefetchView(id)} onPointerDown={() => prefetchView(id)}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-[20px] transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                    style={{ background: current === id ? 'color-mix(in srgb, var(--brand-orange) 9%, transparent)' : 'var(--inner-soft, transparent)', border: '1px solid var(--border)', color: 'var(--ink)' }}
                  >
                    <GradientIcon icon={icon} tone={tone} size={36} />
                    <span className="text-xs font-semibold">{label}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav className="mobile-nav md:hidden fixed bottom-0 left-0 right-0 z-40 safe-bottom pointer-events-none"
        style={{ height: 'var(--bottomnav-h)' }}>
        <div className="pointer-events-auto mx-3 flex items-center px-1.5 pt-1.5 pb-1 rounded-[26px]"
          style={{
            background: 'var(--bar-bg)',
            border: '1px solid var(--border)',
            boxShadow: '0 18px 40px -18px rgba(20,33,61,0.45)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
          }}>
          {tabs.map(({ id, label, icon: Icon, tone }) => {
            const isActive = current === id && !moreOpen
            return (
              <button key={id} onClick={() => go(id)} onPointerEnter={() => prefetchView(id)} onPointerDown={() => prefetchView(id)} aria-current={isActive ? 'page' : undefined} className={tabClass}
                style={{ color: isActive ? 'var(--accent)' : 'var(--muted)' }}>
                {isActive
                  ? <GradientIcon icon={Icon} tone={tone} size={32} />
                  : <span className="inline-flex items-center justify-center" style={{ width: 32, height: 32, color: TONES[tone][theme === 'dark' ? 0 : 1] }}><Icon size={22} /></span>}
                <span className={`text-xs font-medium ${isActive ? 'font-semibold' : ''}`}>{label}</span>
                {isActive && <span aria-hidden className="absolute -top-0.5 h-[3px] w-6 rounded-full" style={{ background: 'var(--brand-orange)' }} />}
              </button>
            )
          })}
          <button onClick={() => setMoreOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={moreOpen} className={tabClass}
            style={{ color: moreActive ? 'var(--accent)' : 'var(--muted)' }}>
            {moreActive
              ? <GradientIcon icon={Ellipsis} tone="indigo" size={32} />
              : <span className="inline-flex items-center justify-center" style={{ width: 32, height: 32, color: TONES.indigo[theme === 'dark' ? 0 : 1] }}><Ellipsis size={22} /></span>}
            <span className={`text-xs font-medium ${moreActive ? 'font-semibold' : ''}`}>More</span>
          </button>
        </div>
      </nav>
    </>
  )
}

// ── Mobile Top Bar ─────────────────────────────────────────────────────────

/** Ring color around a profile picture: the profile's chosen color, or blue until one is picked. */
function profileTone(addr: string): Tone {
  const picked = appStore.getProfile(addr)?.accent
  return picked && picked in TONES ? (picked as Tone) : 'blue'
}

export function MobileTopBar({ title, onNavigate }: { title: string; onNavigate: (view: NavView) => void }) {
  const { address, isConnected } = useArcAccount()
  const { theme, setTheme } = useTheme()
  const notifications = useStoreSelector((s) => s.notifications)
  const { filterNotifications } = useSettings()
  const unread = filterNotifications(notifications).filter((n) => !n.read).length

  const btn = 'relative flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-[var(--surface-muted)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]'

  return (
    <div className="md:hidden sticky top-0 z-40 safe-top"
      style={{ background: 'var(--bar-bg)', borderBottom: '1px solid var(--border)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}>
      <div className="flex min-h-[56px] items-center justify-between gap-2 pl-4 pr-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/logo-96.png" alt="SocialPay logo" width={30} height={30}
            className="flex-shrink-0 rounded-lg" style={{ width: 30, height: 30, objectFit: 'cover' }} />
          <span className="display truncate text-base font-bold" style={{ color: 'var(--ink)' }}>{title}</span>
        </div>
        <div className="flex flex-shrink-0 items-center">
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className={btn} style={{ color: 'var(--muted)' }}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button onClick={() => onNavigate('notifications')} aria-label={unread > 0 ? `Alerts, ${unread} unread` : 'Alerts'} className={btn}
            style={{ color: 'var(--muted)' }}>
            <Bell size={20} />
            {unread > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-bold"
                style={{ background: 'var(--danger)', color: '#fff', fontSize: 10 }}>
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>
          {isConnected && address ? (
            <>
              <button onClick={() => onNavigate('profile')} aria-label="Your profile" className="flex h-11 w-11 shrink-0 items-center justify-center transition-transform active:scale-95">
                {/* Equal width and height with a flex layout, so the ring is a true circle: an inline avatar inside a
                    block box adds line-height space and made it slightly oval. */}
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full p-[2px]"
                  style={{
                    background: `linear-gradient(135deg, ${TONES[profileTone(address)][0]}, ${TONES[profileTone(address)][1]})`,
                    boxShadow: `0 6px 14px -6px ${TONES[profileTone(address)][1]}`,
                  }}
                >
                  <span className="flex h-full w-full shrink-0 items-center justify-center overflow-hidden rounded-full p-[2px]" style={{ background: 'var(--bg)' }}>
                    <Avatar address={address} size={28} className="shrink-0" />
                  </span>
                </span>
              </button>
              <DisconnectButton size={44} />
            </>
          ) : (
            <ConnectKitButton label="Connect" />
          )}
        </div>
      </div>
    </div>
  )
}
