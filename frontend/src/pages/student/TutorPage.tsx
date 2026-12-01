import TutorChat from '@/features/tutor/TutorChat'
import { tutorPage } from './content'
import PageHeader, { MobileTitle } from './sections/PageHeader'
import StudentSidebar from './sections/StudentSidebar'
import StudentTabs from './sections/StudentTabs'

/**
 * Окремий чат з ШІ-репетитором: вільні питання з будь-якої теми, без привʼязки до уроку.
 * У модулі уроку лишається свій чат (кнопка «Не зрозуміло?») з контекстом модуля.
 */
export default function TutorPage() {
  return (
    <div className="flex min-h-screen">
      <StudentSidebar activeId="tutor" />
      <div className="flex min-w-0 flex-1 flex-col">
        <PageHeader title={tutorPage.title} subtitle={tutorPage.subtitle} />
        <main className="flex flex-col gap-6 px-5 pt-6 pb-24 md:px-8 md:pb-8 xl:px-10 xl:py-8">
          <MobileTitle title={tutorPage.title} subtitle={tutorPage.subtitle} />
          <div className="mx-auto flex h-[calc(100dvh-15rem)] min-h-[420px] w-full max-w-3xl md:h-[calc(100dvh-10rem)] xl:h-[calc(100dvh-12rem)]">
            <TutorChat page />
          </div>
        </main>
      </div>
      <StudentTabs activeId="tutor" />
    </div>
  )
}
