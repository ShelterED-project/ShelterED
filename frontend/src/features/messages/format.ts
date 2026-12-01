import { dateTimeLabel, timeLabel } from '@/shared/lib/date'
import { messagesText as t } from './content'
import type { Conversation } from './messagesApi'

/** Сьогодні — лише час, раніше — дата й час. */
export function whenLabel(iso: string): string {
  return new Date(iso).toDateString() === new Date().toDateString() ? timeLabel(iso) : dateTimeLabel(iso)
}

/** Співрозмовник: імʼя вчителя чи батьків або «Адміністрація школи · назва». */
export function conversationTitle(conv: Conversation): string {
  return conv.counterpart.kind === 'school' ? `${t.administration} · ${conv.counterpart.name}` : conv.counterpart.name
}
