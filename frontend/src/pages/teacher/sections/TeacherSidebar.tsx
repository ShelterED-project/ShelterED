import iconMessages from '@/assets/parent/nav-messages.svg'
import iconOverview from '@/assets/parent/nav-overview.svg'
import iconUsers from '@/assets/admin/nav-users.svg'
import iconLessons from '@/assets/student/nav-lessons.svg'
import iconMap from '@/assets/teacher/nav-map.svg'
import iconSchedule from '@/assets/teacher/nav-schedule.svg'
import iconSettings from '@/assets/teacher/nav-settings.svg'
import iconSync from '@/assets/teacher/nav-sync.svg'
import { useCurrentUser } from '@/features/auth/useCurrentUser'
import { useUnreadCount } from '@/features/messages/useUnreadCount'
import AppSidebar from '@/shared/ui/AppSidebar'
import { navRoutes, sidebarNav, teacherRole } from '../content'
import type { NavId } from '../content'

const icons: Record<NavId, string> = {
  overview: iconOverview,
  rollcall: iconUsers,
  lessons: iconLessons,
  messages: iconMessages,
  schedule: iconSchedule,
  map: iconMap,
  sync: iconSync,
  settings: iconSettings,
}

const items = sidebarNav.map((item) => ({ ...item, icon: icons[item.id], to: navRoutes[item.id] }))

export default function TeacherSidebar({ activeId = 'overview' }: { activeId?: NavId }) {
  const user = useCurrentUser()
  const unread = useUnreadCount()
  return (
    <AppSidebar
      items={items.map((item) => (item.id === 'messages' ? { ...item, badge: unread } : item))}
      activeId={activeId}
      userInHeader
      user={{ initials: user?.initials ?? '', name: user?.fullName ?? '', role: teacherRole }}
    />
  )
}
