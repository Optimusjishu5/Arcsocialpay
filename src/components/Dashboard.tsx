import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowDownLeft, ArrowLeftRight, Compass,
  Heart, MessageCircle, Send, Waypoints,
} from 'lucide-react'
import { useArcAccount, useUsdcBalance } from '../hooks/useArcWallet'
import { appStore, useStoreSelector, filterConversationsForAddress, isSameAddress } from '../store/appStore'
import { useTxReconciliationOnLoad, useUsdcTransferWatcher, useBackfillMissingTxRecords } from '../hooks/useTxHistory'
import { Avatar } from './ui/Avatar'
import { BalanceCard } from './dashboard/BalanceCard'
import { LandingHero } from './dashboard/LandingHero'
import { RecentActivity } from './dashboard/RecentActivity'
import { Typewriter } from './dashboard/Typewriter'
import { ActionTile, EmptyRow, Section, StatCard } from './dashboard/ui'
import { CATEGORY_META, countByFilter } from './activity/entries'
import { formatAddress, formatTimestamp } from '../utils/format'
import { copyText } from '../utils/copy'
import type { NavView } from '../types/index'
import { useWalletActivity } from '../hooks/useWalletActivity'

interface Props {
  onNavigate: (view: NavView, extra?: Record<string, string>) => void
}

export function Dashboard({ onNavigate }: Props) {
  const { address, isConnected, isArcChain, switchToArc, isSwitching } = useArcAccount()
  const { display, isLoading: balanceLoading, known: balanceKnown, stale: balanceStale, refetch } = useUsdcBalance(address)
  const conversations = useStoreSelector((s) => s.conversations)
  const posts = useStoreSelector((s) => s.posts)
  // Same list as the Pay and Activity screens: every transaction plus social activity.
  const { entries } = useWalletActivity(address)
  const [copied, setCopied] = useState(false)

  // Reconcile pending history on load and refresh the balance on every USDC transfer.
  useTxReconciliationOnLoad()
  useBackfillMissingTxRecords()
  useUsdcTransferWatcher(address, () => { void refetch() })

  // Counts per type, from the same list the Activity screen shows.
  const counts = useMemo(() => countByFilter(entries), [entries])
  const recentConvs = useMemo(() => filterConversationsForAddress(conversations, address).slice(0, 3), [conversations, address])
  // Newest first, whatever order the list was merged in (own posts, other devices, the server).
  const recentPosts = useMemo(() => [...posts].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3), [posts])

  function copyAddress() {
    if (!address) return
    void copyText(address, 'Address copied').then((ok) => {
      if (ok) {
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }
    })
  }

  if (!isConnected) return <Landing />

  const container = {
    hidden: {},
    show: { transition: { staggerChildren: 0.025 } },
  }
  // Short and light: the cards are readable at once instead of waiting for a long spring.
  const item = { hidden: { opacity: 0, y: 6 }, show: { opacity: 1, y: 0, transition: { duration: 0.16, ease: 'easeOut' as const } } }

  return (
    <div className="relative">
      <Ambient />
      <motion.div variants={container} initial="hidden" animate="show"
        className="relative z-10 flex flex-col gap-5 px-4 pt-4 pb-10 max-w-3xl mx-auto">
        <BalanceCard
          address={address!}
          display={display}
          loading={balanceLoading}
          unavailable={!balanceKnown && !balanceLoading}
          stale={balanceStale}
          copied={copied}
          isArcChain={isArcChain}
          isSwitching={isSwitching}
          onCopy={copyAddress}
          onRefresh={() => { void refetch() }}
          onSwitch={switchToArc}
        />

        <motion.div variants={item} className="grid grid-cols-4 gap-3">
          <ActionTile icon={Send} tone="blue" label="Send" onClick={() => onNavigate('pay', { mode: 'send' })} />
          <ActionTile icon={ArrowDownLeft} tone="green" label="Receive" onClick={() => onNavigate('pay', { mode: 'receive' })} />
          <ActionTile icon={ArrowLeftRight} tone="violet" label="Swap" onClick={() => onNavigate('swap')} />
          <ActionTile icon={Waypoints} tone="amber" label="Bridge" onClick={() => onNavigate('bridge')} />
        </motion.div>

        {entries.length > 0 && (
          <motion.div variants={item} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard icon={CATEGORY_META.send.icon} tone={CATEGORY_META.send.tone} label={CATEGORY_META.send.label} value={counts.send.toLocaleString('en-US')} />
            <StatCard icon={CATEGORY_META.receive.icon} tone={CATEGORY_META.receive.tone} label={CATEGORY_META.receive.label} value={counts.receive.toLocaleString('en-US')} />
            <StatCard icon={CATEGORY_META.swap.icon} tone={CATEGORY_META.swap.tone} label={CATEGORY_META.swap.label} value={counts.swap.toLocaleString('en-US')} />
            <StatCard icon={CATEGORY_META.bridge.icon} tone={CATEGORY_META.bridge.tone} label={CATEGORY_META.bridge.label} value={counts.bridge.toLocaleString('en-US')} />
          </motion.div>
        )}

        <motion.div variants={item}>
          <RecentActivity
            entries={entries}
            onViewAll={() => onNavigate('activity')}
            onSend={() => onNavigate('pay', { mode: 'send' })}
          />
        </motion.div>

        <motion.div variants={item}>
          <Section title="Messages" icon={MessageCircle} tone="violet"
            action={<LinkButton onClick={() => onNavigate('messages')}>View all</LinkButton>}>
            {recentConvs.length === 0 ? (
              <EmptyRow icon={MessageCircle} text="No conversations yet" cta="Start a chat" onCta={() => onNavigate('messages')} />
            ) : (
              recentConvs.map((conv) => {
                const other = conv.participants.find((p) => !isSameAddress(p, address)) ?? conv.participants[0]
                return (
                  <button key={conv.id} onClick={() => onNavigate('messages', { convId: conv.id })}
                    className="flex items-center gap-3 w-full p-3 rounded-2xl text-left transition-colors hover:bg-[color-mix(in_srgb,var(--brand-orange)_6%,transparent)]">
                    <Avatar address={other} size={40} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate" style={{ color: 'var(--ink)' }}>{formatAddress(other)}</div>
                      {conv.lastMessage && <div className="text-xs truncate" style={{ color: 'var(--muted)' }}>{conv.lastMessage.content}</div>}
                    </div>
                    {conv.unreadCount > 0 && (
                      <span className="min-w-[22px] h-[22px] rounded-full text-xs font-bold flex items-center justify-center px-1.5 text-white"
                        style={{ background: 'linear-gradient(135deg,#f7a37c,#e4572e)' }}>
                        {conv.unreadCount}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </Section>
        </motion.div>

        <motion.div variants={item}>
          <Section title="Social feed" icon={Compass} tone="amber"
            action={<LinkButton onClick={() => onNavigate('explore')}>Explore</LinkButton>}>
            {recentPosts.length === 0 ? (
              <EmptyRow icon={Compass} text="No posts yet" cta="Write the first post" onCta={() => onNavigate('explore')} />
            ) : (
              recentPosts.map((post) => (
                <button key={post.id} onClick={() => onNavigate('explore')}
                  className="flex items-start gap-3 w-full p-3 rounded-2xl text-left transition-colors hover:bg-[color-mix(in_srgb,var(--brand-orange)_6%,transparent)]">
                  <Avatar address={post.authorAddress} size={36} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium mb-0.5" style={{ color: 'var(--muted)' }}>
                      {isSameAddress(post.authorAddress, address) ? 'You' : (appStore.getProfile(post.authorAddress)?.username || formatAddress(post.authorAddress))} · {formatTimestamp(post.createdAt)}
                    </div>
                    <p className="text-sm line-clamp-2 break-words" style={{ color: 'var(--ink-2)' }}>{post.content}</p>
                    <div className="flex items-center gap-3 mt-1 text-[11px] tabnum" style={{ color: 'var(--subtle)' }}>
                      <span className="inline-flex items-center gap-1"><Heart size={11} /> {post.likes.length}</span>
                      <span className="inline-flex items-center gap-1"><MessageCircle size={11} /> {post.commentCount}</span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </Section>
        </motion.div>
      </motion.div>
    </div>
  )
}

/** Soft colored light behind the content. Decorative only. */
function Ambient() {
  return (
    <div aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden">
      <div style={{ position: 'absolute', top: '-6%', left: '-8%', width: 380, height: 380, borderRadius: '50%', background: 'radial-gradient(circle, rgba(124,196,242,0.32) 0%, transparent 70%)', filter: 'blur(70px)' }} />
      <div style={{ position: 'absolute', top: '34%', right: '-10%', width: 340, height: 340, borderRadius: '50%', background: 'radial-gradient(circle, rgba(228,87,46,0.14) 0%, transparent 70%)', filter: 'blur(70px)' }} />
      <div style={{ position: 'absolute', bottom: '-8%', left: '18%', width: 320, height: 320, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,194,122,0.22) 0%, transparent 70%)', filter: 'blur(70px)' }} />
    </div>
  )
}

function Landing() {
  return (
    <div className="relative min-h-[calc(100dvh-60px)] flex flex-col items-center justify-center px-6 gap-8 overflow-hidden">
      <Ambient />
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', damping: 24, stiffness: 260 }} className="relative z-10 text-center">
        <LandingHero />
        <h1 className="display font-bold text-4xl mt-2 mb-2" style={{ color: 'var(--ink)', letterSpacing: '-0.035em' }}>SocialPay</h1>
        <Typewriter
          text="Pay, Swap, Bridge, Message & Explore with USDC on Arc. Tap Connect at the top right to get started."
          className="w-full max-w-sm mx-auto px-2 text-[15px] leading-6 sm:text-base min-h-[6rem] sm:min-h-[4.5rem]"
          style={{ color: 'var(--muted)' }}
        />
      </motion.div>
    </div>
  )
}

function LinkButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="text-xs font-semibold px-3 h-8 rounded-full transition-colors hover:bg-[var(--surface-muted)]" style={{ color: 'var(--ink)', border: '1px solid var(--border)', background: 'var(--surface-strong)' }}>
      {children}
    </button>
  )
}
