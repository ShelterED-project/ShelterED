import { useEffect } from 'react'
import { useLocation } from 'react-router'

/** Назва вкладки для кожної сторінки: видно в списку вкладок, історії й для читача екрана. */
const TITLES: Record<string, string> = {
  '/': 'Навчання в укритті',
  '/login': 'Вхід',
  '/register': 'Вхід для учня',
  '/student': 'Мій маршрут',
  '/student/lessons': 'Мої уроки',
  '/student/lesson': 'Урок',
  '/student/me': 'Я',
  '/student/tutor': 'Репетитор',
  '/student/calm': 'Спокій',
  '/student/settings': 'Налаштування',
  '/shelter': 'Режим укриття',
  '/teacher': 'Огляд',
  '/teacher/lessons': 'Конструктор уроків',
  '/teacher/rollcall': 'Перекличка',
  '/teacher/schedule': 'Розклад',
  '/teacher/map': 'Мапа класу',
  '/teacher/messages': 'Повідомлення',
  '/teacher/sync': 'Синхронізація',
  '/teacher/settings': 'Налаштування',
  '/parent': 'Огляд',
  '/parent/progress': 'Прогрес',
  '/parent/messages': 'Повідомлення',
  '/parent/settings': 'Налаштування',
  '/admin': 'Огляд',
  '/admin/classes': 'Класи',
  '/admin/users': 'Користувачі',
  '/admin/alarms': 'Журнал тривог',
  '/admin/messages': 'Повідомлення',
  '/admin/settings': 'Налаштування',
}

export function usePageTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const path = pathname.replace(/\/+$/, '') || '/'
    const title = TITLES[path] ?? (path.startsWith('/teacher/lessons/') ? 'Редактор уроку' : null)
    document.title = title ? `${title} · ShelterED` : 'ShelterED'
  }, [pathname])
}
