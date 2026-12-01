import iconMessages from '@/assets/parent/nav-messages.svg'
import iconNotifications from '@/assets/parent/nav-notifications.svg'
import iconOverview from '@/assets/parent/nav-overview.svg'
import iconSettings from '@/assets/parent/nav-settings.svg'
import iconClasses from '@/assets/admin/nav-classes.svg'
import iconServers from '@/assets/admin/nav-servers.svg'
import iconUsers from '@/assets/admin/nav-users.svg'
import { useCurrentUser } from '@/features/auth/useCurrentUser'
import { useUnreadCount } from '@/features/messages/useUnreadCount'
import AppSidebar from '@/shared/ui/AppSidebar'
import { adminRole, navRoutes, sidebarNav } from '../content'
import type { NavId } from '../content'

const icons: Record<NavId, string> = {
  overview: iconOverview,
  classes: iconClasses,
  users: iconUsers,
  alarms: iconNotifications,
  messages: iconMessages,
  servers: iconServers,
  settings: iconSettings,
}

const items = sidebarNav.map((item) => ({ ...item, icon: icons[item.id], to: navRoutes[item.id] }))

export default function AdminSidebar({ activeId = 'overview' }: { activeId?: NavId }) {
  const user = useCurrentUser()
  const unread = useUnreadCount()
  return (
    <AppSidebar
      items={items.map((item) => (item.id === 'messages' ? { ...item, badge: unread } : item))}
      activeId={activeId}
      user={{ initials: user?.initials ?? '', name: user?.fullName ?? '', role: adminRole }}
    />
  )
}
