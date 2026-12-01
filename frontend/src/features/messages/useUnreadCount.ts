import { useUnreadQuery } from './messagesApi'

/** Як часто перевіряти нові повідомлення. Лише на активній вкладці (енергоменеджер). */
const POLL_MS = 60_000

/** Кількість розмов із непрочитаним; 0 без мережі чи до першої відповіді. */
export function useUnreadCount(): number {
  const { data } = useUnreadQuery(undefined, {
    pollingInterval: POLL_MS,
    skipPollingIfUnfocused: true,
  })
  return data?.conversations ?? 0
}
