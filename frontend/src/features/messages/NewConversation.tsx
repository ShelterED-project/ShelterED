import { childrenLabel, messagesText as t } from './content'
import { useContactsQuery } from './messagesApi'
import type { Recipient } from './messagesApi'

export type Contact = {
  key: string
  recipient: Recipient
  title: string
  subtitle?: string
  group: string
}

const row =
  'flex w-full min-h-[60px] flex-col justify-center rounded-xl px-3 py-2.5 text-left hover:bg-surface-2/60 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none'

/** Кому можна написати: батькам — вчителі дітей і адміністрація, персоналу — батьки за класами. */
export default function NewConversation({ onPick }: { onPick: (contact: Contact) => void }) {
  const { data, isLoading, isError } = useContactsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  })

  if (isLoading) return <p className="p-3 text-sm text-muted">{t.loading}</p>
  if (isError || !data) return <p className="p-3 text-sm text-muted">{t.contactsOffline}</p>

  const contacts: Contact[] = [
    ...data.teachers.map((c) => ({
      key: `teacher-${c.teacher_id}`,
      recipient: { teacher_id: c.teacher_id },
      title: c.name,
      subtitle: childrenLabel(c.children),
      group: t.teachers,
    })),
    ...data.schools.map((s) => ({
      key: `school-${s.school_id}`,
      recipient: { school_id: s.school_id },
      title: `${t.administration} · ${s.name}`,
      group: t.administration,
    })),
    ...data.parents.map((p) => ({
      key: `parent-${p.parent_id}`,
      recipient: { parent_id: p.parent_id },
      title: p.name,
      subtitle: childrenLabel(p.children),
      group: p.children[0]?.class_name ?? '',
    })),
  ]
  if (contacts.length === 0) return <p className="p-3 text-sm text-muted">{t.contactsEmpty}</p>

  const groups = [...new Set(contacts.map((c) => c.group))]
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <section key={group} className="flex flex-col gap-1">
          {group && <h3 className="px-3 text-xs font-bold tracking-[1px] text-accent uppercase">{group}</h3>}
          <ul>
            {contacts
              .filter((c) => c.group === group)
              .map((c) => (
                <li key={c.key}>
                  <button type="button" onClick={() => onPick(c)} className={row}>
                    <span className="text-[15px] font-semibold text-parchment">{c.title}</span>
                    {c.subtitle && <span className="text-xs text-dim">{c.subtitle}</span>}
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
