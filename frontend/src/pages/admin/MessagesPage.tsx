import { useState } from 'react'
import { messagesText as t } from '@/features/messages/content'
import MessagesScreen from '@/features/messages/MessagesScreen'
import AdminHeader from './sections/AdminHeader'
import AdminSidebar from './sections/AdminSidebar'
import AdminTabs from './sections/AdminTabs'
import CreateUserDialog from './sections/CreateUserDialog'
import MobileGreeting from './sections/MobileGreeting'

export default function MessagesPage() {
  const [creating, setCreating] = useState(false)
  return (
    <div className="flex min-h-screen">
      <AdminSidebar activeId="messages" />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader onAddUser={() => setCreating(true)} title={t.title} />
        <main className="flex flex-col gap-5 px-5 pt-6 pb-24 md:px-8 md:pb-8 xl:gap-6 xl:px-10 xl:py-8">
          <MobileGreeting title={t.title} />
          <p className="text-sm text-dim">{t.subtitle.admin}</p>
          <MessagesScreen />
        </main>
      </div>
      <AdminTabs activeId="more" />
      <CreateUserDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
