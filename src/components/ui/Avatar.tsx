import { getAvatarColor, getInitials, formatAddress } from '../../utils/format'
import { useProfile } from '../../store/appStore'

interface AvatarProps {
  address: string
  size?: number
  className?: string
  showRing?: boolean
}

export function Avatar({ address, size = 36, className = '', showRing = false }: AvatarProps) {
  const profile = useProfile(address)
  const name = profile?.username ?? formatAddress(address)
  const seed = profile?.avatarSeed ?? address
  const color = getAvatarColor(seed)
  const initials = getInitials(name, address)
  const fontSize = Math.max(10, Math.round(size * 0.38))

  return (
    <div
      className={`inline-flex items-center justify-center rounded-full select-none flex-shrink-0 font-semibold overflow-hidden ${showRing ? 'ring-2 ring-white dark:ring-gray-800' : ''} ${className}`}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 60%), ${color}`,
        boxShadow: `0 6px 14px -6px ${color}`,
        color: '#fff',
        fontSize,
        fontFamily: "'Space Grotesk', sans-serif",
      }}
    >
      {profile?.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.avatarUrl} alt="" className="w-full h-full rounded-full object-cover" style={{ objectPosition: 'center' }} draggable={false} />
      ) : (
        initials
      )}
    </div>
  )
}
