import { childrenLabel, messagesText as t } from './content'
import { conversationTitle, whenLabel } from './format'
import type { Conversation } from './messagesApi'
import { UnreadBadge } from './MessagesBell'

type Props = {
  conversations: Conversation[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export default function ConversationList({ conversations, selectedId, onSelect }: Props) {
  return (
    <ul className="flex flex-col">
      {conversations.map((conv) => {
        const active = conv.id === selectedId
        const preview = conv.last_message
          ? `${conv.last_message.is_mine ? `${t.you}: ` : ''}${conv.last_message.body}`
          : t.noMessages
        return (
          <li key={conv.id} className="border-t border-line-soft first:border-t-0">
            <button
              type="button"
              onClick={() => onSelect(conv.id)}
              aria-current={active ? 'true' : undefined}
              className={`flex w-full min-h-[72px] items-start gap-3 rounded-xl px-3 py-3 text-left focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                active ? 'bg-surface-2' : 'hover:bg-surface-2/60'
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span
                    className={`truncate text-[15px] ${conv.unread_count > 0 ? 'font-bold text-parchment' : 'font-semibold text-parchment'}`}
                  >
                    {conversationTitle(conv)}
                  </span>
                  <span className="shrink-0 text-xs text-dim">{whenLabel(conv.last_message_at)}</span>
                </span>
                {conv.children.length > 0 && (
                  <span className="block truncate text-xs text-dim">{childrenLabel(conv.children)}</span>
                )}
                <span className="mt-1 flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${conv.unread_count > 0 ? 'text-parchment' : 'text-muted'}`}>
                    {preview}
                  </span>
                  {conv.unread_count > 0 && (
                    <>
                      <UnreadBadge count={conv.unread_count} className="shrink-0" />
                      <span className="sr-only">{t.unread(conv.unread_count)}</span>
                    </>
                  )}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
