import type { StudentTestStatus } from '@/features/student/studentApi'
import { todayLabel } from '@/shared/lib/date'
import { pluralUk } from '@/shared/lib/plural'

// Ім'я батьків беремо з сесії (useCurrentUser), дітей — з GET /parent/children.
export const parentRole = 'Батьки'

export const greeting = { hello: 'Вітаємо', date: todayLabel({ capitalize: true }) }

export const childPicker = { label: 'Дитина' }

export const loading = 'Завантажуємо дані…'
export const offline = 'Немає звʼязку з сервером. Показано останні збережені дані.'

export const safetyStatus = {
  alert: (time: string, drill: boolean) => (drill ? `Тренувальна тривога з ${time}` : `Повітряна тривога з ${time}`),
  noAlert: 'Тривоги зараз немає',
  inShelter: (name: string) => `${name} в укритті`,
  safe: (name: string) => `${name} в безпеці`,
  noMark: (name: string) => `${name}: ще немає відмітки в перекличці`,
  noRollCall: 'Вчитель ще не почав перекличку',
  calm: 'Усе спокійно',
  markedAt: (time: string) => `Відмітка о ${time}`,
  noMarkText: 'Щойно дитина натисне «Я в укритті» чи «Я в безпеці», статус зʼявиться тут.',
  calmText: 'Коли почнеться тривога, тут буде видно, чи дитина в укритті.',
  dataTime: (time: string) => `Дані на ${time}`,
  dataOffline: 'Без звʼязку: останні збережені дані',
  note: 'Оновлюється саме. Якщо в укритті немає звʼязку, дані підтягнуться, щойно він зʼявиться.',
}

export const kpis = {
  lessons: {
    label: 'Уроків дитини за тиждень',
    hint: (started: number) => `розпочато ${started} ${pluralUk(started, ['урок', 'уроки', 'уроків'])}`,
  },
  time: {
    label: 'Час навчання дитини',
    value: (minutes: number) => `${minutes} хв`,
    hint: (total: number) => `за весь час ${total} хв`,
  },
  score: {
    label: 'Середній бал дитини в тестах',
    hint: (n: number) => (n === 0 ? 'тестів ще немає' : `за ${n} ${pluralUk(n, ['тест', 'тести', 'тестів'])}`),
  },
  gaps: {
    label: 'Що повторити дитині',
    hint: (n: number) => (n === 0 ? 'прогалин немає' : pluralUk(n, ['предмет', 'предмети', 'предметів'])),
  },
}

export const week = {
  title: 'Навчання дитини за тиждень',
  range: 'останні 7 днів',
  // Хвилини — плановий час завершених за день модулів (backend StudyTime), а не час на екрані.
  hint: 'Число над стовпчиком — хвилини уроків, які дитина завершила за день.',
  value: (minutes: number) => `${minutes} хв`,
  minutes: (day: string, minutes: number) => `${day}: ${minutes} хв`,
  empty: 'За останній тиждень дитина ще не проходила уроків.',
}

export const homework = {
  title: 'Що повторити з дитиною вдома',
  all: 'Усі',
  gap: (subject: string) => ({ title: subject, note: 'тест не складено або вікно тесту спливло' }),
  test: (title: string, status: string) => ({ title, note: status }),
  moleSays: (n: number) =>
    n === 0
      ? 'Прогалин немає! Можна просто спитати, що було найцікавішим.'
      : 'Почніть з першої теми у списку: 10 хвилин разом краще, ніж година наодинці.',
}

export const testStatus: Record<StudentTestStatus, string> = {
  passed: 'складено',
  not_passed: 'не складено',
  closing_soon: 'скоро закриється',
  pending: 'ще не пройдено',
}

export const linkChild = {
  title: 'Додати дитину',
  text: 'Код дає класний керівник або адміністрація школи. Він діє 7 днів.',
  emptyTitle: 'Привʼяжіть дитину',
  emptyText: 'Щоб бачити статус безпеки й прогрес, введіть код, який дав класний керівник.',
  placeholder: 'Код від вчителя',
  required: 'Введіть код від вчителя',
  relation: 'Ким ви доводитеся дитині',
  relationRequired: 'Оберіть, ким ви доводитеся дитині',
  relationPlaceholder: 'Ким ви доводитеся дитині?',
  submit: 'Додати',
  submitting: 'Перевіряємо…',
  added: (name: string) => `Дитину ${name} додано.`,
}

export const teacherMessage = {
  title: 'Повідомлення',
  unread: (n: number) =>
    `${n} ${pluralUk(n, ['розмова має', 'розмови мають', 'розмов мають'])} нові повідомлення від школи.`,
  open: 'Відкрити',
}

export const visibility = {
  title: 'Що ви бачите про дитину',
  items: [
    { text: 'Статус переклички дитини', visible: true },
    { text: 'Прогрес і пропущені теми', visible: true },
    { text: 'Настрій за тиждень словами, без окремих відповідей', visible: true },
    { text: 'Геолокацію — ми її не збираємо', visible: false },
    { text: 'Дані інших учнів класу', visible: false },
  ],
}

export const progressPage = {
  title: 'Прогрес дитини',
  subtitle: (name: string) => `Уроки, тести й теми: ${name}`,
  filter: { subject: 'Предмет', allSubjects: 'Усі предмети' },
  lessons: {
    title: 'Уроки дитини',
    empty: 'Дитина ще не проходила уроків.',
    modules: (done: number, total: number) => `${done} з ${total} ${pluralUk(total, ['модуля', 'модулів', 'модулів'])}`,
    minutes: (n: number) => `${n} хв`,
  },
  tests: {
    title: 'Тести дитини',
    empty: 'Дитина ще не проходила тестів.',
    emptySubject: 'З цього предмета тестів поки немає.',
    score: (score: number) => `${Math.round(score)}%`,
    attempts: (n: number) => `${n} ${pluralUk(n, ['спроба', 'спроби', 'спроб'])}`,
    deadline: (date: string) => `до ${date}`,
  },
  map: {
    title: 'Мапа знань дитини',
    empty: 'У дитини ще немає предметів.',
    emptySubject: 'З цього предмета даних поки немає.',
    lessons: (done: number, total: number) => `${done} з ${total} уроків`,
    gap: 'варто повторити',
    score: (score: number) => `середній бал ${Math.round(score)}%`,
  },
  wellbeing: {
    title: 'Як почувається дитина цього тижня',
    week: (from: string, to: string) => `${from} – ${to}`,
    offline: 'Зведення видно лише з інтернетом: ми не зберігаємо його на пристрої.',
    tipsTitle: 'Що можна зробити',
    about:
      'Це не тест і не оцінка стану: дитина лише обирає картинку погоди, коли хоче. Окремих відповідей ви не бачите.',
  },
}

export const parentSettings = {
  childrenTitle: 'Мої діти',
  noChildren: 'Дітей ще не додано.',
  access: 'Доступ до дитини мають',
  accessNote: 'Якщо тут є незнайомі люди, зверніться до класного керівника: він може їх відвʼязати.',
}

export type NavId = 'overview' | 'progress' | 'messages' | 'settings'
export type TabId = 'overview' | 'progress' | 'chat' | 'more'

export const navRoutes: Partial<Record<NavId | TabId, string>> = {
  overview: '/parent',
  progress: '/parent/progress',
  messages: '/parent/messages',
  chat: '/parent/messages',
  settings: '/parent/settings',
  more: '/parent/settings',
}

export const sidebarNav: { id: NavId; label: string }[] = [
  { id: 'overview', label: 'Головна' },
  { id: 'progress', label: 'Прогрес дитини' },
  { id: 'messages', label: 'Повідомлення' },
  { id: 'settings', label: 'Налаштування' },
]

export const mobileTabs: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Головна' },
  { id: 'progress', label: 'Прогрес дитини' },
  { id: 'chat', label: 'Повідомлення' },
  { id: 'more', label: 'Налаштування' },
]
