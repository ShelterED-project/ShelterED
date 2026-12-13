import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { getErrorMessage } from '@/features/auth/errors'
import type { ParentChild } from '@/features/parent/parentApi'
import { childName } from '@/features/parent/useParentChildren'
import { card, heading, outlineButton } from '@/pages/settings/sections/styles'
import { shortDateLabel } from '@/shared/lib/date'
import { useConfirm } from '@/shared/ui/useConfirm'
import Select from '@/shared/ui/Select'
import { deletion as t, reasonLabels, statusLabels } from './content'
import { useDeletionRequestsQuery, useRequestDeletionMutation } from './privacyApi'
import type { DeletionReason } from './privacyApi'

const reasons = Object.entries(reasonLabels) as [DeletionReason, string][]
const field =
  'h-12 w-full rounded-[10px] border border-line bg-oil px-3 text-base text-parchment outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40'

/** Батьки просять школу видалити дані дитини й бачать стан своїх запитів (і після видалення,
 * коли дитини вже немає в списку). */
export default function ParentDeletionCard({ childList }: { childList: ParentChild[] }) {
  const [childId, setChildId] = useState('')
  const [reason, setReason] = useState<DeletionReason | ''>('')
  const [fieldError, setFieldError] = useState<string>()
  const [sent, setSent] = useState(false)
  const requests = useDeletionRequestsQuery(undefined, { refetchOnMountOrArgChange: true })
  const [request, { isLoading, error }] = useRequestDeletionMutation()
  const [confirm, dialog] = useConfirm()

  const child = childList.find((c) => c.child_id === childId) ?? (childList.length === 1 ? childList[0] : undefined)

  async function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    setSent(false)
    if (!child || !reason) {
      setFieldError(t.reasonRequired)
      return
    }
    setFieldError(undefined)
    if (!(await confirm(t.confirm(childName(child))))) return
    try {
      await request({ studentId: child.child_id, reason }).unwrap()
      setSent(true)
      setReason('')
    } catch {
      // Текст помилки нижче.
    }
  }

  const message = fieldError ?? (error ? getErrorMessage(error) : undefined)
  const history = requests.data ?? []
  if (childList.length === 0 && history.length === 0) return null
  return (
    <section className={card}>
      {dialog}
      <div>
        <h2 className={heading}>{t.parentTitle}</h2>
        <p className="mt-1 text-sm leading-5 text-dim">{t.parentText}</p>
      </div>
      {childList.length > 0 && (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
          {childList.length > 1 && (
            <Select aria-label={t.child} value={childId} onChange={(e) => setChildId(e.target.value)} className={field}>
              <option value="">{t.child}</option>
              {childList.map((c) => (
                <option key={c.child_id} value={c.child_id}>
                  {childName(c)}
                </option>
              ))}
            </Select>
          )}
          <Select
            aria-label={t.reason}
            value={reason}
            onChange={(e) => setReason(e.target.value as DeletionReason | '')}
            className={field}
          >
            <option value="">{t.reasonPlaceholder}</option>
            {reasons.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <button type="submit" disabled={isLoading} className={`${outlineButton} text-danger`}>
            {isLoading ? t.submitting : t.submit}
          </button>
        </form>
      )}
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
      {sent && (
        <p role="status" className="text-sm text-safe">
          {t.sent}
        </p>
      )}
      {history.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold text-muted">{t.history}</p>
          <ul className="flex flex-col">
            {history.map((r) => (
              <li key={r.id} className="py-1 text-sm text-parchment">
                {t.request(r.student_name ?? t.deletedStudent, shortDateLabel(r.created_at))}
                <span className={r.status === 'pending' ? 'text-accent' : 'text-dim'}> · {statusLabels[r.status]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
