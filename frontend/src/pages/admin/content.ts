import type { ListedRole } from '@/features/admin/adminApi'
import { todayLabel } from '@/shared/lib/date'
import { pluralUk } from '@/shared/lib/plural'

// Ім'я адміна беремо з сесії (useCurrentUser); посади й назви школи в API немає.
export const adminRole = 'Адміністрація'

export const school = {
  name: 'Моя школа',
  subtitle: 'Панель адміністрації',
  date: todayLabel(),
}

export const loading = 'Завантажуємо дані школи…'
export const offline = 'Немає звʼязку з сервером. Показано останні отримані дані.'

export const minutesLabel = (n: number) => (n < 60 ? `${n} хв` : `${Math.floor(n / 60)} год ${n % 60} хв`)

export const alertBanner = {
  active: (time: string, drill: boolean) => (drill ? `Тренувальна тривога з ${time}` : `Повітряна тривога з ${time}`),
  marked: (marked: number, total: number) =>
    total === 0 ? 'Перекличку в класах ще не почато.' : `Відмітились ${marked} з ${total} учнів.`,
  calm: 'Тривоги зараз немає',
  calmText: 'Коли почнеться тривога, тут буде видно, скільки учнів уже в укритті.',
  journal: 'Журнал тривог',
}

export const kpis = {
  shelter: {
    label: 'В укритті зараз',
    hint: (total: number, safe: number) => (total === 0 ? 'переклички немає' : `з ${total} учнів, ще ${safe} в безпеці`),
  },
  classes: {
    label: 'Класів',
    hint: (teachers: number) => `${teachers} ${pluralUk(teachers, ['вчитель', 'вчителі', 'вчителів'])}`,
  },
  alarms: {
    label: 'Тривог за тиждень',
    hint: (minutes: number) => (minutes === 0 ? 'тривог не було' : `разом ${minutesLabel(minutes)}`),
  },
  servers: { label: 'Локальні сервери', value: '—', hint: 'Моніторинг серверів зʼявиться пізніше' },
}

export const classes = {
  title: 'Класи в укритті',
  all: 'Усі класи',
  empty: 'Класів ще немає.',
  noRollCall: 'переклички немає',
  allMarked: 'усі відмітились',
  missing: (n: number) => `${n} не відмітились`,
}

export const users = {
  title: 'Вчителі',
  summary: (n: number) => `${n} ${pluralUk(n, ['вчитель', 'вчителі', 'вчителів'])}`,
  empty: 'Вчителів ще немає.',
  all: 'Усі користувачі',
  invite: 'Додати користувача',
}

export const roleLabels: Record<ListedRole, string> = {
  teacher: 'Вчитель',
  admin: 'Адміністрація',
  student: 'Учень',
}

export const alarms = {
  title: 'Журнал тривог',
  recent: 'Останні тривоги',
  all: 'Увесь журнал',
  export: 'Експорт CSV',
  empty: 'За цей період тривог не було.',
  ongoing: 'триває',
  drill: 'тренувальна',
  manual: 'ручна',
  fromApi: 'з API тривог',
  wholeSchool: 'уся школа',
  columns: { date: 'Дата', start: 'Початок', end: 'Відбій', duration: 'Тривалість', scope: 'Де', kind: 'Тип' },
  range: { from: 'Від', to: 'До', apply: 'Показати' },
  csvName: (from: string, to: string) => `alerts_${from}_${to}.csv`,
}

export const alertSource = {
  title: 'Автоматичні тривоги',
  off: 'Вимкнено: токен API тривог не налаштовано. Працює лише ручна кнопка «Тривога».',
  ok: (time: string) => `Працюють · остання перевірка ${time}`,
  down: (since: string | null) =>
    since ? `Не відповідають з ${since}. Працює ручна кнопка «Тривога».` : 'Ще жодного разу не відповіли. Працює ручна кнопка «Тривога».',
  error: (code: string) => `Остання помилка: ${code}`,
  interval: (s: number) => `Перевірка кожні ${s} с`,
  locations: 'Локації школи',
  region: 'область',
  raion: 'район',
  hromada: 'громада',
  city: 'місто',
  notSet: '—',
  settings: 'Змінити в налаштуваннях',
}

export const alertEvents = {
  title: 'Журнал подій',
  subtitle: 'Що відбувалося під час тривог: хто оголосив, де відкривали перекличку, скільки учнів відмітились',
  empty: 'За цей період подій не було.',
  startApi: (type: string) => `${type} · з API тривог`,
  startManual: (drill: boolean) => (drill ? 'Тренувальна тривога' : 'Ручна тривога'),
  by: (name: string) => `оголосив(-ла) ${name}`,
  noRollCall: 'уроку не було — перекличку не відкривали',
  end: 'Відбій',
  rollOpen: (cls: string) => `Перекличка відкрита · ${cls}`,
  rollClosed: (cls: string) => `Перекличка закрита · ${cls}`,
  rollNow: (cls: string) => `Перекличка триває · ${cls}`,
  marks: (inShelter: number, safe: number, total: number) => {
    const missing = Math.max(0, total - inShelter - safe)
    return `в укритті ${inShelter}, у безпеці ${safe}, без відмітки ${missing} з ${total}`
  },
  types: {
    air_raid: 'Повітряна тривога',
    artillery_shelling: 'Загроза артобстрілу',
    urban_fights: 'Вуличні бої',
    chemical: 'Хімічна загроза',
    nuclear: 'Радіаційна загроза',
  } as Record<string, string>,
  unknownType: 'Тривога',
}

export const classesPage = {
  title: 'Класи',
  subtitle: 'Створення класів, коди для учнів, вчителі й учні',
  add: 'Новий клас',
  form: {
    name: 'Назва',
    namePlaceholder: '5-А',
    grade: 'Рік навчання',
    year: 'Навчальний рік',
    yearHint: 'У форматі 2026/2027',
    save: 'Зберегти',
    create: 'Створити',
    cancel: 'Скасувати',
    nameRequired: 'Вкажіть назву класу',
    yearInvalid: 'Формат: 2026/2027',
  },
  joinCode: 'Код для учнів',
  joinCodeUntil: (date: string) => `діє до ${date}`,
  newCode: 'Новий код',
  confirmNewCode: 'Старий код перестане діяти одразу. Видати новий?',
  teachers: 'Вчителі класу',
  noTeachers: 'Вчителя не призначено',
  addTeacher: 'Призначити вчителя',
  removeTeacher: (name: string) => `Зняти ${name} з класу`,
  students: 'Учні',
  showStudents: 'Показати учнів',
  hideStudents: 'Сховати учнів',
  edit: 'Змінити',
  remove: 'Видалити',
  confirmRemove: (name: string) => `Видалити клас ${name}? Видалити можна лише клас без учнів.`,
  grade: (grade: number, year: string) => `${grade} клас · ${year}`,
}

export const usersPage = {
  title: 'Користувачі',
  subtitle: 'Вчителі, адміністрація, учні й батьки школи',
  add: 'Додати користувача',
  search: 'Пошук за імʼям',
  filterAll: 'Усі',
  empty: 'Нікого не знайдено.',
  count: (n: number) => `${n} ${pluralUk(n, ['користувач', 'користувачі', 'користувачів'])}`,
  parentsNote:
    'Батьки бачать дитину після привʼязки кодом, який видає вчитель або адміністрація. У списку батьки, створені школою, і привʼязані до її учнів.',
  parent: {
    role: 'Батьки',
    children: (names: string) => `Діти: ${names}`,
    noChildren: 'Дитину ще не привʼязано',
    access: {
      active: (date: string) => `Має доступ · входили ${date}`,
      neverLoggedIn: 'Має доступ · ще не входили',
      disabled: 'Доступ вимкнено',
    },
  },
}

export const accounts = {
  deactivate: 'Вимкнути доступ',
  activate: 'Увімкнути доступ',
  inactive: 'доступ вимкнено',
  confirmDeactivate: (name: string) =>
    `Вимкнути доступ для ${name}? Вхід і всі відкриті сесії перестануть діяти. Увімкнути можна будь-коли.`,
  newPassword: 'Новий пароль',
  passwordPlaceholder: 'Від 8 символів',
  passwordLength: 'Пароль — від 8 до 128 символів',
  passwordSet: (name: string) => `Пароль для ${name} змінено. Передайте його людині; її сесії завершено.`,
  save: 'Зберегти',
}

export const schoolSettings = {
  title: 'Налаштування школи',
  alerts: {
    title: 'Тривоги для школи',
    text: 'Тривога області вмикає тривогу школи завжди. Щоб реагувати й на тривоги ближче, вкажіть район, громаду чи місто школи.',
    region: (code: string) => `Область (uid ${code}) задана під час підключення школи.`,
    raion: 'Район',
    hromada: 'Громада',
    city: 'Місто',
    hint: 'Номер (uid) локації з «Повного списку локацій» alerts.in.ua. Порожньо — не враховувати.',
    listLink: 'Відкрити список локацій',
    invalid: 'Лише цифри, до 9 знаків',
    save: 'Зберегти',
    saving: 'Зберігаємо…',
    saved: 'Збережено. Діє з наступної перевірки тривог.',
    offline: 'Налаштування школи видно лише з інтернетом.',
  },
}

export type NavId = 'overview' | 'classes' | 'users' | 'alarms' | 'messages' | 'servers' | 'settings'
export type TabId = 'overview' | 'classes' | 'alarms' | 'more'

export const navRoutes: Partial<Record<NavId | TabId, string>> = {
  overview: '/admin',
  classes: '/admin/classes',
  users: '/admin/users',
  alarms: '/admin/alarms',
  messages: '/admin/messages',
  settings: '/admin/settings',
  more: '/admin/users',
}

export const sidebarNav: { id: NavId; label: string }[] = [
  { id: 'overview', label: 'Огляд' },
  { id: 'classes', label: 'Класи' },
  { id: 'users', label: 'Користувачі' },
  { id: 'alarms', label: 'Журнал тривог' },
  { id: 'messages', label: 'Повідомлення' },
  { id: 'servers', label: 'Локальні сервери' },
  { id: 'settings', label: 'Налаштування школи' },
]

export const mobileTabs: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Огляд' },
  { id: 'classes', label: 'Класи' },
  { id: 'alarms', label: 'Тривоги' },
  { id: 'more', label: 'Люди' },
]
