import { pluralUk } from '@/shared/lib/plural'
import type { ChildRef } from './messagesApi'

export const messagesText = {
  title: 'Повідомлення',
  subtitle: {
    parent: 'Листування з вчителями й адміністрацією школи',
    teacher: 'Листування з батьками учнів ваших класів',
    admin: 'Спільна скринька адміністрації школи',
  },
  bell: (n: number) =>
    n > 0 ? `Повідомлення: ${n} ${pluralUk(n, ['нова розмова', 'нові розмови', 'нових розмов'])}` : 'Повідомлення',
  loading: 'Завантажуємо…',
  offlineList: 'Немає зʼєднання: розмови видно лише з інтернетом.',
  empty: 'Розмов ще немає.',
  newConversation: 'Написати',
  newConversationTitle: 'Кому написати',
  contactsEmpty: 'Немає кому написати: дитину ще не привʼязано до класу.',
  contactsOffline: 'Список контактів видно лише з інтернетом.',
  teachers: 'Вчителі',
  administration: 'Адміністрація школи',
  back: 'Назад',
  pickConversation: 'Оберіть розмову зліва або напишіть нове повідомлення.',
  noMessages: 'Повідомлень ще немає. Напишіть перше.',
  messagesOffline: 'Не вдалося завантажити повідомлення. Перевірте зʼєднання.',
  placeholder: 'Ваше повідомлення…',
  send: 'Надіслати',
  sending: 'надсилається…',
  failed: 'Не надіслано',
  retry: 'Повторити',
  noConnection: 'Немає зʼєднання',
  you: 'Ви',
  adminSuffix: 'адміністрація',
  unread: (n: number) => `${n} ${pluralUk(n, ['нове', 'нові', 'нових'])}`,
  chars: (n: number, max: number) => `${n} / ${max}`,
}

/** «Марія Бондаренко (5-А), Іван Петренко (7-Б)» */
export function childrenLabel(children: ChildRef[]): string {
  return children.map((c) => (c.class_name ? `${c.name} (${c.class_name})` : c.name)).join(', ')
}
