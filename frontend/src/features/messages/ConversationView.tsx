import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { useOnline } from '@/features/sync/useConnection'
import { generateId } from '@/shared/lib/uuid'
import { messagesText as t } from './content'
import { whenLabel } from './format'
import { useConversationMessagesQuery, useMarkReadMutation, useSendMessageMutation } from './messagesApi'
import type { AuthorRole, Message, Recipient } from './messagesApi'

/** Як часто оновлювати відкриту розмову. Лише на активній вкладці (енергоменеджер). */
const POLL_MS = 15_000
const MAX_CHARS = 2000

export type OpenConversation = {
  /** null — нова розмова: зʼявиться з першим повідомленням */
  id: string | null
  recipient: Recipient
  title: string
  subtitle?: string
}

type Pending = { id: string; body: string; failed: boolean }

type Props = {
  conversation: OpenConversation
  viewerRole: AuthorRole
  onCreated: (conversationId: string) => void
  onBack: () => void
}

function authorLabel(message: Message, viewerRole: AuthorRole): string {
  // Батькам видно, що відповіла адміністрація, а не конкретний вчитель.
  return message.author_role === 'admin' && viewerRole === 'parent'
    ? `${message.author_name} · ${t.adminSuffix}`
    : message.author_name
}

function Bubble({ mine, children }: { mine: boolean; children: ReactNode }) {
  return (
    <li className={`flex max-w-[85%] flex-col gap-1 ${mine ? 'self-end items-end' : 'self-start items-start'}`}>
      {children}
    </li>
  )
}

export default function ConversationView({ conversation, viewerRole, onCreated, onBack }: Props) {
  const online = useOnline()
  const conversationId = conversation.id
  const messages = useConversationMessagesQuery(conversationId ?? '', {
    skip: conversationId === null,
    pollingInterval: POLL_MS,
    skipPollingIfUnfocused: true,
    refetchOnMountOrArgChange: true,
  })
  const [send] = useSendMessageMutation()
  const [markRead] = useMarkReadMutation()
  const [text, setText] = useState('')
  const [pending, setPending] = useState<Pending[]>([])
  const endRef = useRef<HTMLDivElement>(null)
  const markedRef = useRef<string | null>(null)

  // Від старих до нових; нові (зокрема щойно надіслані) — унизу.
  const list = [...(messages.data ?? [])].reverse()
  const newestForeign = messages.data?.find((m) => !m.is_mine)?.id ?? null

  // Відкрили розмову чи прийшло нове чуже повідомлення — позначаємо прочитаною.
  useEffect(() => {
    if (!conversationId || !newestForeign || markedRef.current === newestForeign) return
    markedRef.current = newestForeign
    void markRead(conversationId)
  }, [conversationId, newestForeign, markRead])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [list.length, pending.length])

  async function deliver(item: Pending) {
    setPending((items) => items.map((p) => (p.id === item.id ? { ...p, failed: false } : p)))
    try {
      const sent = await send({
        ...conversation.recipient,
        id: item.id,
        body: item.body,
      }).unwrap()
      // Із чергового показу зникне саме, щойно зʼявиться в стрічці (нова розмова ще вантажиться).
      if (!conversationId) onCreated(sent.conversation_id)
    } catch {
      // Той самий id при повторі: сервер не створить дубля, якщо перша спроба таки дійшла.
      setPending((items) => items.map((p) => (p.id === item.id ? { ...p, failed: true } : p)))
    }
  }

  function submit(e?: FormEvent) {
    e?.preventDefault()
    const body = text.trim()
    if (!body || !online) return
    const item = { id: generateId(), body, failed: false }
    setPending((items) => [...items, item])
    setText('')
    void deliver(item)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit()
  }

  const sentIds = new Set(list.map((m) => m.id))
  const shownPending = pending.filter((p) => !sentIds.has(p.id))

  return (
    <section className="flex min-h-[60vh] flex-1 flex-col rounded-[22px] border border-line bg-surface md:min-h-0">
      <header className="flex items-center gap-3 border-b border-line-soft p-4">
        <button
          type="button"
          onClick={onBack}
          className="flex h-11 shrink-0 items-center rounded-[10px] border border-line px-3 text-sm font-semibold text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none md:hidden"
        >
          {t.back}
        </button>
        <div className="min-w-0">
          <h2 className="truncate font-heading text-lg leading-6 text-parchment">{conversation.title}</h2>
          {conversation.subtitle && <p className="truncate text-xs text-dim">{conversation.subtitle}</p>}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:max-h-[60vh]">
        {messages.isError && !messages.data && (
          <p role="status" className="text-sm text-muted">
            {t.messagesOffline}
          </p>
        )}
        {messages.isLoading && (
          <p role="status" className="text-sm text-muted">
            {t.loading}
          </p>
        )}
        {!messages.isLoading && list.length === 0 && shownPending.length === 0 && !messages.isError && (
          <p className="text-sm text-muted">{t.noMessages}</p>
        )}
        <ul className="flex flex-col gap-3">
          {list.map((m) => (
            <Bubble key={m.id} mine={m.is_mine}>
              {!m.is_mine && <span className="text-xs font-semibold text-dim">{authorLabel(m, viewerRole)}</span>}
              <p
                className={`rounded-2xl px-4 py-2.5 text-[15px] leading-[22px] whitespace-pre-wrap break-words ${
                  m.is_mine ? 'bg-accent-soft text-parchment' : 'bg-surface-2 text-parchment'
                }`}
              >
                {m.body}
              </p>
              <span className="text-[11px] text-dim">{whenLabel(m.created_at)}</span>
            </Bubble>
          ))}
          {shownPending.map((p) => (
            <Bubble key={p.id} mine>
              <p className="rounded-2xl bg-accent-soft px-4 py-2.5 text-[15px] leading-[22px] whitespace-pre-wrap break-words text-parchment opacity-70">
                {p.body}
              </p>
              {p.failed ? (
                <span className="flex items-center gap-2 text-xs text-danger">
                  {t.failed}
                  <button
                    type="button"
                    onClick={() => void deliver(p)}
                    disabled={!online}
                    className="min-h-11 rounded-md px-2 font-semibold text-accent underline focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-50"
                  >
                    {t.retry}
                  </button>
                </span>
              ) : (
                <span className="text-[11px] text-dim">{t.sending}</span>
              )}
            </Bubble>
          ))}
        </ul>
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex flex-col gap-2 border-t border-line-soft p-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={MAX_CHARS}
          rows={3}
          aria-label={t.placeholder}
          placeholder={t.placeholder}
          className="w-full resize-none rounded-[10px] border border-line bg-oil px-3 py-2.5 text-[15px] text-parchment placeholder:text-dim focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-dim">
            {online ? (
              t.chars(text.length, MAX_CHARS)
            ) : (
              <span className="font-semibold text-accent">{t.noConnection}</span>
            )}
          </span>
          <button
            type="submit"
            disabled={!online || text.trim().length === 0}
            className="flex h-11 items-center justify-center rounded-[10px] bg-accent px-5 text-sm font-semibold text-oil focus-visible:ring-2 focus-visible:ring-parchment/60 focus-visible:outline-none disabled:opacity-50"
          >
            {t.send}
          </button>
        </div>
      </form>
    </section>
  )
}
