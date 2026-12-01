import iconMessages from '@/assets/parent/nav-messages.svg'
import iconOverview from '@/assets/parent/nav-overview.svg'
import iconProgress from '@/assets/parent/nav-progress.svg'
import iconSettings from '@/assets/parent/nav-settings.svg'
import { useCurrentUser } from '@/features/auth/useCurrentUser'
import { useUnreadCount } from '@/features/messages/useUnreadCount'
import AppSidebar from '@/shared/ui/AppSidebar'
import { navRoutes, parentRole, sidebarNav } from '../content'
import type { NavId } from '../content'

const icons: Record<NavId, string> = {
  overview: iconOverview,
  progress: iconProgress,
  messages: iconMessages,
  settings: iconSettings,
}

const items = sidebarNav.map((item) => ({ ...item, icon: icons[item.id], to: navRoutes[item.id] }))

export default function Sidebar({ activeId = 'overview' }: { activeId?: NavId }) {
  const user = useCurrentUser()
  const unread = useUnreadCount()
  return (
    <AppSidebar
      items={items.map((item) => (item.id === 'messages' ? { ...item, badge: unread } : item))}
      activeId={activeId}
      user={{ initials: user?.initials ?? '', name: user?.fullName ?? '', role: parentRole }}
    />
  )
}
