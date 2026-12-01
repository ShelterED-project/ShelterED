import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useCurrentUser } from '@/features/auth/useCurrentUser'
import { childrenLabel, messagesText as t } from './content'
import ConversationList from './ConversationList'
import { conversationTitle } from './format'
import ConversationView from './ConversationView'
import type { OpenConversation } from './ConversationView'
import { useConversationsQuery } from './messagesApi'
import type { AuthorRole, Conversation, Recipient } from './messagesApi'
import NewConversation from './NewConversation'
import type { Contact } from './NewConversation'

/** Кому писати в наявній розмові: батьки — вчителю чи школі, персонал — батькам. */
function recipientOf(conv: Conversation): Recipient {
  if (conv.counterpart.kind === 'teacher') return { teacher_id: conv.counterpart.id }
  if (conv.counterpart.kind === 'school') return { school_id: conv.counterpart.id }
  return { parent_id: conv.counterpart.id }
}

function sameRecipient(a: Recipient, b: Recipient): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

const panel =
  'flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-3 md:w-[340px] md:shrink-0 xl:w-[380px]'

/**
 * Список розмов і відкрита розмова. Вибрана розмова — у `?c=<id>`, тож «Назад» у браузері
 * повертає до списку. На телефоні показуємо або список, або розмову; від md — поруч.
 */
export default function MessagesScreen() {
  const user = useCurrentUser()
  const role = (user?.role ?? 'parent') as AuthorRole
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('c')
  const [draft, setDraft] = useState<OpenConversation | null>(null)
  const [picking, setPicking] = useState(false)
  const {
    data: conversations,
    isLoading,
    isError,
  } = useConversationsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  })

  const selected = conversations?.find((c) => c.id === selectedId) ?? null
  const open: OpenConversation | null = selected
    ? {
        id: selected.id,
        recipient: recipientOf(selected),
        title: conversationTitle(selected),
        subtitle: selected.children.length > 0 ? childrenLabel(selected.children) : undefined,
      }
    : draft

  function select(id: string | null) {
    setDraft(null)
    setPicking(false)
    setParams(id ? { c: id } : {})
  }

  function pick(contact: Contact) {
    // Розмова з цим адресатом уже є — відкриваємо її замість нової.
    const existing = conversations?.find((c) => sameRecipient(recipientOf(c), contact.recipient))
    if (existing) return select(existing.id)
    setPicking(false)
    setParams({})
    setDraft({
      id: null,
      recipient: contact.recipient,
      title: contact.title,
      subtitle: contact.subtitle,
    })
  }

  function created(id: string) {
    // Поки список розмов не оновився, тримаємо чернетку вже з id, щоб вікно не зникало.
    setDraft((d) => (d ? { ...d, id } : d))
    setParams({ c: id })
  }

  const showConversation = open !== null && !picking

  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start">
      <div className={`${panel} ${showConversation ? 'hidden md:flex' : 'flex'}`}>
        <div className="flex items-center justify-between gap-3 px-1">
          <h2 className="font-heading text-xl leading-7 text-parchment">
            {picking ? t.newConversationTitle : t.title}
          </h2>
          <button
            type="button"
            onClick={() => setPicking((v) => !v)}
            className="flex h-11 shrink-0 items-center rounded-[10px] border border-line px-4 text-sm font-semibold text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            {picking ? t.back : t.newConversation}
          </button>
        </div>
        {picking ? (
          <NewConversation onPick={pick} />
        ) : isLoading ? (
          <p className="px-3 text-sm text-muted">{t.loading}</p>
        ) : isError && !conversations ? (
          <p className="px-3 text-sm text-muted">{t.offlineList}</p>
        ) : conversations && conversations.length > 0 ? (
          <ConversationList conversations={conversations} selectedId={selectedId} onSelect={select} />
        ) : (
          <p className="px-3 text-sm text-muted">{t.empty}</p>
        )}
      </div>

      {showConversation ? (
        <ConversationView
          key={JSON.stringify(open.recipient)}
          conversation={open}
          viewerRole={role}
          onCreated={created}
          onBack={() => select(null)}
        />
      ) : (
        <p className="hidden flex-1 rounded-[22px] border border-dashed border-line p-8 text-sm text-muted md:block">
          {t.pickConversation}
        </p>
      )}
    </div>
  )
}
