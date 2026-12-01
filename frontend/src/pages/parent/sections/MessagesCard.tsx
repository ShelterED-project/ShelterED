import { Link } from 'react-router'
import iconMessages from '@/assets/parent/nav-messages.svg'
import { useUnreadCount } from '@/features/messages/useUnreadCount'
import { navRoutes, teacherMessage as t } from '../content'

/** Нагадування про нові повідомлення від школи; без нового картки немає. */
export default function MessagesCard() {
  const unread = useUnreadCount()
  if (unread === 0) return null
  return (
    <section className="flex items-center gap-4 rounded-[22px] border border-accent/40 bg-surface p-5 md:p-6">
      <img src={iconMessages} alt="" width={28} height={28} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-xl leading-7 text-parchment">{t.title}</h2>
        <p className="text-sm text-muted">{t.unread(unread)}</p>
      </div>
      <Link
        to={navRoutes.messages ?? '/parent'}
        className="flex h-11 shrink-0 items-center rounded-[10px] bg-accent px-4 text-sm font-semibold text-oil focus-visible:ring-2 focus-visible:ring-parchment/60 focus-visible:outline-none"
      >
        {t.open}
      </Link>
    </section>
  )
}
