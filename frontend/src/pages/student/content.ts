import { todayLabel } from '@/shared/lib/date'
import { pluralUk } from '@/shared/lib/plural'

// Моків немає: там, де мають бути дані з API, стоїть заглушка «Сюди: …» з описом, що саме додати.
// Коли зʼявиться API, замінити на RTK Query + локальне сховище
// (принцип 1: інтерфейс читає з локального сховища, а не з констант у коді).
// Кількість записів у черзі не заглушка: її дає useOutboxCount.

// Ім'я учня беремо з сесії (useCurrentUser); клас дасть API.
export const studentRole = 'Учень'

export const greeting = {
  hello: 'Привіт',
  date: todayLabel({ capitalize: true }),
  subtitle: todayLabel({ capitalize: true }),
}

export const alertNotice = {
  title: 'Триває повітряна тривога',
  drillTitle: 'Триває тренувальна тривога',
  open: 'Режим укриття',
}

export const lessonBanner = {
  now: 'Урок зараз',
  next: 'Наступний урок',
  none: 'На сьогодні уроків немає',
  noPack: 'Пакет на сьогодні ще не збережено',
  noPackText: 'Підключись до мережі один раз, і уроки збережуться на пристрої.',
  noLessonsText: 'Відпочивай або повтори пройдене.',
  // Уроки сьогодні були, але за розкладом усі вже минули: їх усе одно можна пройти з пакета.
  allDone: 'Уроки на сьогодні завершено',
  allDoneTitle: 'Повтори або пройди пропущене',
  allDoneText: (count: number, word: string) => `Сьогодні ${count} ${word}, усі збережено на пристрої.`,
  toLessons: 'До уроків',
  open: 'Відкрити урок',
  breathe: 'Подихати',
}

/** Чи сьогоднішній урок (текст і медіа) уже на пристрої: один рядок у банері, «Уроках» і налаштуваннях. */
export const backpackStatus = {
  title: 'Сьогоднішній урок',
  saved: (size: string) => `Урок збережено на телефоні ✓ (${size})`,
  saving: (video: boolean, done: number, total: number) =>
    `Зберігаю ${video ? 'відео' : 'малюнки'}… ${done} з ${total}`,
  waiting: (video: boolean, done: number, total: number) =>
    `Текст уроку на телефоні ✓. ${video ? 'Відео' : 'Малюнки'} збережу, коли буде інтернет (${done} з ${total})`,
  unsupported: 'Текст уроку на телефоні ✓. Відео відкриються лише з інтернетом',
}

export const route = {
  title: 'Мій маршрут на сьогодні',
  range: (done: number, total: number) => `Пройдено ${done} з ${total}`,
  loading: 'Шукаю твій маршрут…',
  moleNoPack: 'Підключись до мережі один раз, і я збережу сьогоднішні уроки.',
  statusLabel: { done: 'Пройдено', current: 'Зараз', todo: 'Далі' },
  moleStart: (lesson: string) => `Далі урок «${lesson}».`,
  moleDone: 'Усе, що є, пройдено. Молодець!',
  moleEmpty: 'Сьогодні уроків немає. Відпочивай!',
  go: 'Піти',
  breatheFirst: 'Спершу подихати',
}

export const checkIn = {
  title: 'Перекличка класу',
  text: 'Відміться, щоб вчитель знав, що ти в безпеці.',
  shelter: 'Я в укритті',
  safe: 'Я в безпеці вдома',
  offlineNote: 'Без мережі — відправимо, щойно зʼявиться зв’язок',
}

export const sync = {
  noPack: 'Пакет на сьогодні ще не збережено',
  saved: (time: string) => `Пакет на сьогодні збережено · оновлено о ${time}`,
}

export const calm = { title: 'Хвилинка спокою', text: 'Вдих 4 · пауза 4 · видих 6 · 2 хв' }

export const todayLessons = {
  title: 'Мої уроки',
  backpackReady: 'Рюкзак на сьогодні зібрано',
  backpackMissing: 'Рюкзак на сьогодні ще не зібрано',
  backpackText: (lessons: number) =>
    `${lessons} ${pluralUk(lessons, ['урок', 'уроки', 'уроків'])} · усе працює без інтернету`,
  backpackMissingText: 'Підключись до мережі один раз, і уроки збережуться на пристрої.',
  updated: (time: string) => `оновлено ${time}`,
  allSubjects: 'Усі предмети',
  otherSubject: 'Інше',
  view: { days: 'Дні', subjects: 'Предмети' },
  today: (weekday: string) => `Сьогодні · ${weekday}`,
  tomorrow: (weekday: string) => `Завтра · ${weekday}`,
  empty: 'На сьогодні уроків немає.',
  modules: (n: number) => `${n} ${pluralUk(n, ['модуль', 'модулі', 'модулів'])}`,
  minutes: (n: number) => `${n} хв`,
  withTest: 'тест',
  withWindow: (hours: number) => `тест з вікном ${hours} год`,
  now: 'зараз',
  done: 'Пройдено',
  offline: 'офлайн ✓',
  inBackpack: 'у Рюкзаку',
  windowTests: {
    title: 'Тести з вікном',
    empty: 'Відкритих тестів немає.',
    note: 'Тест можна пройти будь-коли у вікні, навіть в укритті.',
    until: (when: string) => `до ${when}`,
    hoursLeft: (n: number) => `ще ${n} год`,
    daysLeft: (n: number) => `ще ${n} ${pluralUk(n, ['день', 'дні', 'днів'])}`,
  },
  gaps: {
    title: 'Пропущені теми',
    lessons: (done: number, total: number) => `${done} з ${total} уроків пройдено`,
    toMap: 'На мапу',
  },
}

export type NavId = 'route' | 'lessons' | 'tutor' | 'calm' | 'me' | 'settings'

/** Розділи з готовою сторінкою мають маршрут; решта поки без переходу. */
export const navRoutes: Partial<Record<NavId, string>> = {
  route: '/student',
  lessons: '/student/lessons',
  tutor: '/student/tutor',
  me: '/student/me',
  calm: '/student/calm',
  settings: '/student/settings',
}

export const tutorPage = {
  title: 'Репетитор',
  subtitle: 'Кріт Мамай пояснить будь-яку тему з уроків',
}

export const calmPage = {
  title: 'Спокій',
  subtitle: 'Тихо, без звуку, у своєму темпі',
  offlineNoTexts: 'Щоб відповісти «Як ти зараз?», підключись до мережі один раз. Подихати можна й зараз.',
  answeredToday: 'Сьогоднішня відповідь уже є. Якщо настрій змінився, можна обрати іншу картинку.',
  change: 'Змінити відповідь',
  call: 'Подзвонити',
  breathing: {
    title: 'Хвилинка спокою',
    text: 'Вдих 4 · пауза 4 · видих 6 · 2 хв',
    hint: 'Сядь зручно. Дихай повільно разом з колом. Можна з заплющеними очима.',
    start: 'Почати',
    pause: 'Пауза',
    resume: 'Далі',
    again: 'Ще раз',
    done: 'Молодець. Можна повторити, скільки захочеш.',
    phases: { inhale: 'Вдихни', hold: 'Затримай', exhale: 'Видихни' },
    durations: [1, 2, 5],
    duration: (minutes: number) => `${minutes} хв`,
    durationLabel: 'Тривалість',
    note: 'Без звуку · коло світиться в ритмі дихання',
    left: (seconds: number) => `ще ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
  },
  history: {
    empty: 'Тут зʼявляться твої картинки, коли ти відповідатимеш кілька днів.',
    onlyYou: 'бачиш лише ти',
    noAnswer: 'без відповіді',
  },
  // Хто що бачить — за docs/wellbeing-checkin.md (розділ «Хто що бачить»).
  privacy:
    'Можна відповідати раз на день або не відповідати зовсім. Батьки бачать лише коротке зведення за тиждень словами. Вчителі й школа відповідей не бачать.',
  mole: 'Мені теж буває страшно. Подихаймо разом.',
  exercises: {
    title: 'Вправи',
    breathing: { title: 'Дихання з вогником', text: 'Вдих 4, пауза 4, видих 6', meta: '1 · 2 · 5 хв' },
  },
}

export const mePage = {
  title: 'Я',
  filter: { subject: 'Предмет', allSubjects: 'Усі предмети' },
  updated: (time: string) => `Оновлено ${time}`,
  notComputed: 'Сервер ще не порахував твій прогрес. Пройди урок, і він зʼявиться.',
  loading: 'Завантаження…',
  offline: 'Немає звʼязку, показано останні збережені дані.',
  offlineEmpty: 'Немає звʼязку. Прогрес зʼявиться, щойно підключишся до мережі.',
  study: {
    title: 'Час навчання',
    week: 'За 7 днів',
    total: 'Усього',
    minutes: (n: number) => `${n} хв`,
    hint: 'Рахуються завершені модулі.',
  },
  tests: {
    title: 'Мої тести',
    empty: 'Тестів поки немає.',
    emptySubject: 'З цього предмета тестів поки немає.',
    status: {
      closing_soon: 'Скоро закінчиться вікно',
      pending: 'Ще не здано',
      not_passed: 'Не складено',
      passed: 'Складено',
    },
    deadline: (when: string) => `здати до ${when}`,
    noWindow: 'без обмеження часу',
    attempts: (n: number) => `спроб: ${n}`,
  },
  lessons: {
    title: 'Мої уроки',
    empty: 'Уроків поки немає.',
    modules: (done: number, total: number) => `модулів ${done} з ${total}`,
    done: 'Пройдено',
  },
}

export const studentSettings = {
  subtitle: 'Профіль, Рюкзак і цей пристрій',
  pinNote: 'Імʼя чи PIN змінює вчитель. Якщо забув PIN, попроси вчителя скинути його: при наступному вході придумаєш новий.',
  profile: { title: 'Профіль', role: 'Учень' },
  quiet: {
    title: 'Тихий режим',
    sound: 'Звук',
    soundNote: 'Вимкнено — усе можна пройти без звуку',
    subtitles: 'Субтитри до відео',
    subtitlesNote: 'Завжди увімкнені',
    always: '✓ завжди',
  },
  offline: {
    title: 'Рюкзак і офлайн',
    packs: 'Уроки на пристрої',
    packsDays: (n: number) => `Рюкзак зібрано ${n} ${pluralUk(n, ['день', 'дні', 'днів'])} наперед`,
    packsNone: 'Рюкзак ще не зібрано: підключись до мережі',
    login: 'Офлайн-вхід',
    loginOn: 'Збережено на цьому пристрої',
    loginOff: 'Не збережено',
    app: 'Без інтернету',
    appOn: 'Застосунок відкриється й без мережі',
    appOff: 'Відкрий застосунок раз з інтернетом',
    persist: 'Захист даних',
    persistOn: 'Браузер не стиратиме уроки й відповіді',
    persistOff: 'Без захисту браузер може стерти уроки, коли бракує місця',
    persistButton: 'Захистити',
    persistDenied: 'Браузер не дозволив. Встанови застосунок на головний екран і спробуй ще раз.',
    ready: '✓ готово',
    notYet: 'ще ні',
  },
  sync: {
    title: 'Синхронізація',
    internet: 'Інтернет',
    online: 'Є звʼязок',
    offline: 'Немає звʼязку',
    last: 'Остання синхронізація',
    never: 'Ще не було',
    queue: 'Черга',
    queueValue: (n: number) =>
      n === 0 ? 'Усе відправлено' : `${n} ${pluralUk(n, ['запис чекає', 'записи чекають', 'записів чекають'])} на звʼязок`,
    button: 'Синхронізувати зараз',
    busy: 'Синхронізуємо…',
  },
  device: {
    title: 'Пристрій',
    id: (id: string) => `ID ${id}`,
    used: (used: string) => `Займає ${used}`,
    installed: 'застосунок',
    browser: 'у браузері',
  },
  mole: 'Рюкзак збирається сам — тобі нічого робити не треба!',
  signOut: 'Вийти',
  signOutPending: (n: number) =>
    `${n} ${pluralUk(n, ['запис ще не відправлено', 'записи ще не відправлено', 'записів ще не відправлено'])}. Вони відправляться, коли ти знову увійдеш.`,
}

export const sidebarNav: { id: NavId; label: string }[] = [
  { id: 'route', label: 'Маршрут' },
  { id: 'lessons', label: 'Уроки' },
  { id: 'tutor', label: 'Репетитор' },
  { id: 'calm', label: 'Спокій' },
  { id: 'me', label: 'Я' },
  { id: 'settings', label: 'Налаштування' },
]

export type TabId = Exclude<NavId, 'settings'>

export const mobileTabs: { id: TabId; label: string }[] = [
  { id: 'route', label: 'Маршрут' },
  { id: 'lessons', label: 'Уроки' },
  { id: 'tutor', label: 'Репетитор' },
  { id: 'calm', label: 'Спокій' },
  { id: 'me', label: 'Я' },
]

export const lessonPage = {
  backpack: 'Рюкзак ✓',
  progress: (module: number, card: number, total: number) => `Модуль ${module} · картка ${card} з ${total}`,
  minutes: (n: number) => `≈ ${n} хв`,
  cardEyebrow: (card: number, kind: string) => `Картка ${card} · ${kind}`,
  kinds: { text: 'Текст', image: 'Малюнок', video: 'Відео' } as Record<string, string>,
  nextCard: (card: number) => `Далі · картка ${card}`,
  nextStep: 'Далі',
  back: 'Назад',
  next: 'Далі',
  outline: { shelter: 'Укриттєва частина', main: 'Основна частина' },
  module: (n: number, title: string) => `Модуль ${n} · ${title}`,
  test: (questions: number) => `Тест · ${questions} ${pluralUk(questions, ['питання', 'питання', 'питань'])}`,
  moduleMinutes: (n: number) => `${n} хв`,
  testWindow: (hours: number) => `вікно ${hours} год`,
  testPractice: 'тренувальний',
  reviewHint: 'Натисни на крок, щоб переглянути його ще раз',
  reviewBadge: 'Перегляд',
  reviewNote: 'Це повторний перегляд: твій прогрес і результати не зміняться.',
  reviewDone: 'Готово',
  reviewAgain: 'Переглянути ще раз',
  queue: (n: number) => (n === 0 ? 'Черга порожня' : `${n} ${pluralUk(n, ['запис', 'записи', 'записів'])} в черзі`),
  queueSent: 'усе відправлено',
  queueWaiting: 'відправимо, щойно зʼявиться звʼязок',
  queueNote: 'Пройдені модулі збережено на пристрої.',
}
