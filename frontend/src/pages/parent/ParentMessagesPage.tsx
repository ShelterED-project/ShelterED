import { messagesText } from '@/features/messages/content'
import MessagesScreen from '@/features/messages/MessagesScreen'
import MobileHeader from './sections/MobileHeader'
import MobileTabs from './sections/MobileTabs'
import Sidebar from './sections/Sidebar'
import TopBar from './sections/TopBar'

export default function ParentMessagesPage() {
  return (
    <div className="flex min-h-screen">
      <Sidebar activeId="messages" />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader />
        <TopBar childList={[]} selected={null} onChange={() => {}} title={messagesText.title} />
        <main className="flex flex-col gap-5 px-5 pt-6 pb-24 md:gap-6 md:px-10 md:py-8">
          <p className="text-sm text-dim">{messagesText.subtitle.parent}</p>
          <MessagesScreen />
        </main>
      </div>
      <MobileTabs activeId="chat" />
    </div>
  )
}
