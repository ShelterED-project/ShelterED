/** Дата школи (YYYY-MM-DD) як «Середа, 11 листопада». Полудень UTC: день не зсувається поясом. */
export function dayLabel(date: string): string {
  const text = new Date(`${date}T12:00:00Z`).toLocaleDateString('uk-UA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** «08:30:00» → «08:30»; null — «—» (додатковий урок без часу) */
export function hhmm(time: string | null): string {
  return time ? time.slice(0, 5) : '—'
}

export const schedule = {
  title: 'Розклад на тиждень',
  show: 'Розклад на тиждень',
  hide: 'Сховати розклад',
  loading: 'Завантажуємо розклад…',
  offline: 'Немає звʼязку: розклад недоступний.',
  noLessons: 'Уроків немає.',
  adminNote: 'Зміни діють лише на обрану дату; тижневий розклад не змінюється. Пакет уроків дня оновиться сам.',
  replace: 'Замінити',
  cancelLesson: 'Скасувати',
  restore: 'Повернути',
  remove: 'Прибрати',
  replaced: 'замінено',
  extra: 'додатковий',
  cancelled: 'скасовано',
  cancelledLesson: 'Скасований урок',
  addLesson: '+ Додати урок',
  confirmCancel: (subject: string, day: string) => `Скасувати ${subject} на ${day.toLocaleLowerCase('uk')}?`,
  subject: 'Предмет',
  start: 'Початок',
  end: 'Кінець',
  save: 'Зберегти',
  cancelEdit: 'Скасувати',
  fill: 'Оберіть предмет і час',
  timeOrder: 'Кінець має бути пізніше за початок',
  // Вчитель
  addExtra: '+ Додатковий урок',
  lesson: 'Урок',
  lessonPlaceholder: 'Оберіть опублікований урок',
  noPublished: 'Немає опублікованих уроків: спершу опублікуйте урок у конструкторі.',
  timeOptional: 'Час (необовʼязково): без часу урок буде в пакеті дня, але не стане «поточним».',
  timePair: 'Вкажіть і початок, і кінець або залиште обидва порожніми',
  lessonRequired: 'Оберіть урок',
  confirmRemove: (title: string) => `Прибрати додатковий урок «${title}»?`,
}
