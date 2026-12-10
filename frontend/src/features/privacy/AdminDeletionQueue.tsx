import { getErrorMessage } from '@/features/auth/errors'
import { shortDateLabel } from '@/shared/lib/date'
import { useConfirm } from '@/shared/ui/useConfirm'
import { deletion as t, reasonLabels } from './content'
import { useConfirmDeletionMutation, useDeletionRequestsQuery, useRejectDeletionMutation } from './privacyApi'
import type { DeletionRequest } from './privacyApi'

const button =
  'h-9 rounded-lg border border-line-strong px-3 text-xs font-semibold whitespace-nowrap hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'

/** Черга запитів на видалення даних учнів школи: підтвердити (безповоротно) або відхилити. */
export default function AdminDeletionQueue() {
  const { data } = useDeletionRequestsQuery('pending', { refetchOnMountOrArgChange: true })
  const [approve, approveState] = useConfirmDeletionMutation()
  const [reject, rejectState] = useRejectDeletionMutation()
  const [confirm, dialog] = useConfirm()
  const busy = approveState.isLoading || rejectState.isLoading
  const error = approveState.error ?? rejectState.error

  async function decide(r: DeletionRequest, ok: boolean) {
    const name = r.student_name ?? t.deletedStudent
    if (!(await confirm(ok ? t.confirmApprove(name) : t.confirmReject(name)))) return
    try {
      await (ok ? approve(r.id) : reject(r.id)).unwrap()
    } catch {
      // Текст помилки нижче.
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-5 xl:p-6">
      {dialog}
      <div>
        <h2 className="font-heading text-xl leading-7 text-parchment">{t.adminTitle}</h2>
        <p className="mt-1 text-sm text-dim">{t.adminText}</p>
      </div>
      {!data || data.length === 0 ? (
        <p className="text-sm text-muted">{t.adminEmpty}</p>
      ) : (
        <ul className="flex flex-col">
          {data.map((r, i) => (
            <li
              key={r.id}
              className={`flex flex-wrap items-center justify-between gap-3 py-3 ${i > 0 ? 'border-t border-line-soft' : ''}`}
            >
              <span className="min-w-0">
                <span className="block text-[15px] font-medium text-parchment">
                  {r.student_name ?? t.deletedStudent}
                </span>
                <span className="block text-xs text-dim">
                  {[r.reason && reasonLabels[r.reason], t.byRole[r.requested_by_role], shortDateLabel(r.created_at)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void decide(r, false)}
                  className={`${button} text-parchment`}
                >
                  {t.reject}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void decide(r, true)}
                  className={`${button} text-danger`}
                >
                  {t.approve}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {getErrorMessage(error)}
        </p>
      )}
    </section>
  )
}
