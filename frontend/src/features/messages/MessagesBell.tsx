import { Link } from 'react-router'
// Хмарка чату, як у бічному меню: дзвіночок у шапці вчителя вже означає «Тривога».
import iconBell from '@/assets/parent/nav-messages.svg'
import { messagesText as t } from './content'
import { useUnreadCount } from './useUnreadCount'

/** Число непрочитаних розмов; «9+», щоб значок не розтягувався. */
export function UnreadBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span
      aria-hidden="true"
      className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] leading-none font-bold text-oil ${className}`}
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}

/** Значок повідомлень у шапці: веде до повідомлень і показує, скільки розмов мають нове. */
export default function MessagesBell({ to }: { to: string }) {
  const count = useUnreadCount()
  return (
    <Link
      to={to}
      aria-label={t.bell(count)}
      title={t.bell(count)}
      className="relative flex size-11 shrink-0 items-center justify-center rounded-xl border border-line hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
    >
      <img src={iconBell} alt="" width={20} height={20} />
      <UnreadBadge count={count} className="absolute -top-1.5 -right-1.5" />
    </Link>
  )
}
