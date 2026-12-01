import type { ComponentType } from 'react'
import { createBrowserRouter } from 'react-router'
import AlertWatcher from '@/features/alerts/AlertWatcher'
import RequireGuest from '@/features/auth/RequireGuest'
import RequireRole from '@/features/auth/RequireRole'
import LandingPage from '@/pages/landing/LandingPage'
import LoginPage from '@/pages/login/LoginPage'
import NotFoundPage from '@/pages/not-found/NotFoundPage'
import RegisterPage from '@/pages/register/RegisterPage'
import ShelterModePage from '@/pages/shelter/ShelterModePage'
import CalmPage from '@/pages/student/CalmPage'
import LessonPage from '@/pages/student/LessonPage'
import LessonsPage from '@/pages/student/LessonsPage'
import MePage from '@/pages/student/MePage'
import StudentSettingsPage from '@/pages/student/SettingsPage'
import StudentPage from '@/pages/student/StudentPage'
import TutorPage from '@/pages/student/TutorPage'
import RootLayout from './RootLayout'

/**
 * Сторінки вчителя, батьків і адміністрації вантажаться окремими файлами: учневі на дешевому
 * телефоні не треба качати редактор уроків (зі стисненням відео) щоразу. Офлайн це не ламає:
 * Service Worker кешує всі файли збірки заздалегідь (vite.config.ts, globPatterns).
 */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default })

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    // Поки вантажиться файл сторінки при першому відкритті — порожньо (без попередження в консолі).
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <LandingPage /> },
      {
        element: <RequireGuest />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireRole roles={['student']} />,
        children: [
          {
            // Спостерігач тривог: відкриває режим укриття, коли починається тривога.
            element: <AlertWatcher />,
            children: [
              { path: '/student', element: <StudentPage /> },
              { path: '/student/lessons', element: <LessonsPage /> },
              { path: '/student/lesson', element: <LessonPage /> },
              { path: '/student/me', element: <MePage /> },
              { path: '/student/tutor', element: <TutorPage /> },
              { path: '/student/calm', element: <CalmPage /> },
              { path: '/student/settings', element: <StudentSettingsPage /> },
              { path: '/shelter', element: <ShelterModePage /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole roles={['teacher']} />,
        children: [
          { path: '/teacher', lazy: page(() => import('@/pages/teacher/TeacherPage')) },
          { path: '/teacher/lessons', lazy: page(() => import('@/pages/teacher/lessons/LessonsListPage')) },
          { path: '/teacher/lessons/:lessonId', lazy: page(() => import('@/pages/teacher/lessons/LessonEditorPage')) },
          { path: '/teacher/rollcall', lazy: page(() => import('@/pages/teacher/RollCallPage')) },
          { path: '/teacher/schedule', lazy: page(() => import('@/pages/teacher/SchedulePage')) },
          { path: '/teacher/map', lazy: page(() => import('@/pages/teacher/ClassMapPage')) },
          { path: '/teacher/messages', lazy: page(() => import('@/pages/teacher/MessagesPage')) },
          { path: '/teacher/sync', lazy: page(() => import('@/pages/teacher/SyncPage')) },
          { path: '/teacher/settings', lazy: page(() => import('@/pages/teacher/SettingsPage')) },
        ],
      },
      {
        element: <RequireRole roles={['parent']} />,
        children: [
          { path: '/parent', lazy: page(() => import('@/pages/parent/ParentPage')) },
          { path: '/parent/progress', lazy: page(() => import('@/pages/parent/ParentProgressPage')) },
          { path: '/parent/messages', lazy: page(() => import('@/pages/parent/ParentMessagesPage')) },
          { path: '/parent/settings', lazy: page(() => import('@/pages/parent/ParentSettingsPage')) },
        ],
      },
      {
        element: <RequireRole roles={['admin']} />,
        children: [
          { path: '/admin', lazy: page(() => import('@/pages/admin/AdminPage')) },
          { path: '/admin/classes', lazy: page(() => import('@/pages/admin/AdminClassesPage')) },
          { path: '/admin/users', lazy: page(() => import('@/pages/admin/AdminUsersPage')) },
          { path: '/admin/alarms', lazy: page(() => import('@/pages/admin/AdminAlarmsPage')) },
          { path: '/admin/messages', lazy: page(() => import('@/pages/admin/MessagesPage')) },
          { path: '/admin/settings', lazy: page(() => import('@/pages/admin/AdminSettingsPage')) },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
