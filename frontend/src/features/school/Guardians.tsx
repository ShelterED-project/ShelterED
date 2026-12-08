import { getErrorMessage } from '@/features/auth/errors'
import { shortDateLabel } from '@/shared/lib/date'
import { useConfirm } from '@/shared/ui/useConfirm'
import { relationLabels } from './relations'
import { useGuardiansQuery, useUnlinkGuardianMutation } from './schoolApi'
import type { Guardian } from './schoolApi'

const t = {
  loading: 'Завантажуємо…',
  offline: 'Немає звʼязку: список дорослих недоступний.',
  empty: 'До дитини ще ніхто не привʼязаний.',
  you: 'ви',
  linked: (date: string) => `привʼязано ${date}`,
  unlink: 'Відвʼязати',
  confirmUnlink: (name: string) =>
    `Відвʼязати ${name}? Ця людина більше не бачитиме статус безпеки й прогрес дитини.`,
}

function fullName(g: Guardian): string {
  return [g.display_name, g.last_name].filter(Boolean).join(' ')
}

type Props = {
  studentId: string
  /** Вчитель класу й адмін: кнопка «Відвʼязати» */
  canUnlink?: boolean
  /** Поточний користувач-батьки: позначити себе «ви» */
  meId?: string
}

/** Дорослі, привʼязані до дитини: хто, ким доводиться, коли привʼязаний. */
export default function Guardians({ studentId, canUnlink = false, meId }: Props) {
  const { data, isLoading, isError } = useGuardiansQuery(studentId, { refetchOnMountOrArgChange: true })
  const [unlink, unlinkState] = useUnlinkGuardianMutation()
  const [confirm, dialog] = useConfirm()

  async function onUnlink(g: Guardian) {
    if (!(await confirm(t.confirmUnlink(fullName(g))))) return
    try {
      await unlink({ studentId, parentId: g.parent_id }).unwrap()
    } catch {
      // Текст помилки нижче.
    }
  }

  if (isLoading)
    return (
      <p role="status" className="text-xs text-muted">
        {t.loading}
      </p>
    )
  if (isError && !data) return <p className="text-xs text-muted">{t.offline}</p>
  if (!data || data.length === 0) return <p className="text-xs text-muted">{t.empty}</p>
  return (
    <div className="flex flex-col gap-1">
      {dialog}
      <ul className="flex flex-col">
        {data.map((g) => (
          <li key={g.parent_id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <span className="min-w-0">
              <span className="block text-sm font-medium text-parchment">
                {fullName(g)}
                {g.parent_id === meId && <span className="font-normal text-dim"> ({t.you})</span>}
              </span>
              <span className="block text-xs leading-4 text-dim">
                {[g.relation && relationLabels[g.relation], g.email, t.linked(shortDateLabel(g.linked_at))]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            {canUnlink && (
              <button
                type="button"
                onClick={() => void onUnlink(g)}
                disabled={unlinkState.isLoading}
                className="h-9 rounded-lg border border-line-strong px-3 text-xs font-semibold whitespace-nowrap text-danger hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60"
              >
                {t.unlink}
              </button>
            )}
          </li>
        ))}
      </ul>
      {unlinkState.error && (
        <p role="alert" className="text-xs text-danger">
          {getErrorMessage(unlinkState.error)}
        </p>
      )}
    </div>
  )
}
