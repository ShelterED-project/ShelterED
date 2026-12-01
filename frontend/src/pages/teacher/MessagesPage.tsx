import { messagesText as t } from '@/features/messages/content'
import MessagesScreen from '@/features/messages/MessagesScreen'
import TeacherHeader from './sections/TeacherHeader'
import TeacherSidebar from './sections/TeacherSidebar'
import TeacherTabs from './sections/TeacherTabs'

export default function MessagesPage() {
  return (
    <div className="flex min-h-screen">
      <TeacherSidebar activeId="messages" />
      <div className="flex min-w-0 flex-1 flex-col">
        <TeacherHeader />
        <main className="flex flex-col gap-5 px-5 pt-6 pb-24 md:px-8 md:pb-8 xl:gap-6 xl:px-10 xl:py-8">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-2xl leading-[30px] text-parchment">{t.title}</h1>
            <p className="text-sm text-dim">{t.subtitle.teacher}</p>
          </div>
          <MessagesScreen />
        </main>
      </div>
      <TeacherTabs activeId="more" />
    </div>
  )
}
