import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { getErrorMessage } from '@/features/auth/errors'
import { useClassScheduleQuery, useSubjectsQuery } from '@/features/teacher/teacherApi'
import type { ScheduleItem } from '@/features/teacher/teacherApi'
import { useConfirm } from '@/shared/ui/useConfirm'
import Select from '@/shared/ui/Select'
import { dayLabel, hhmm, schedule as t } from './content'
import { useCreateOverrideMutation, useDeleteOverrideMutation, useOverridesQuery, useSlotsQuery } from './scheduleApi'
import type { Slot } from './scheduleApi'

const DAYS = 7
const button =
  'h-8 rounded-lg border border-line-strong px-2.5 text-xs font-semibold whitespace-nowrap text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'
const input =
  'h-10 rounded-lg border border-line bg-oil px-2 text-sm text-parchment outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40'

type Editing = { date: string; slot?: { id: string; subjectId: string; startsAt: string; endsAt: string } }

/** Форма предмета й часу: заміна слота на дату або додатковий урок. */
function LessonForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial: { subjectId: string; startsAt: string; endsAt: string }
  busy: boolean
  onSave: (v: { subjectId: string; startsAt: string; endsAt: string }) => void
  onCancel: () => void
}) {
  const subjects = useSubjectsQuery()
  const [subjectId, setSubjectId] = useState(initial.subjectId)
  const [startsAt, setStartsAt] = useState(initial.startsAt)
  const [endsAt, setEndsAt] = useState(initial.endsAt)
  const [error, setError] = useState<string>()

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!subjectId || !startsAt || !endsAt) return setError(t.fill)
    if (endsAt <= startsAt) return setError(t.timeOrder)
    setError(undefined)
    onSave({ subjectId, startsAt, endsAt })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2 rounded-lg bg-surface-2 p-3">
      <Select aria-label={t.subject} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className={input}>
        <option value="">{t.subject}</option>
        {(subjects.data ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      <div className="flex items-center gap-2">
        <input
          type="time"
          aria-label={t.start}
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          className={`${input} flex-1`}
        />
        <span className="text-dim">–</span>
        <input
          type="time"
          aria-label={t.end}
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          className={`${input} flex-1`}
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={`${button} border-accent text-accent`}>
          {t.save}
        </button>
        <button type="button" onClick={onCancel} className={button}>
          {t.cancelEdit}
        </button>
      </div>
    </form>
  )
}

/** Розклад класу на тиждень для адміністрації: скасувати, замінити, повернути, додати урок на дату. */
export default function AdminClassSchedule({ classId }: { classId: string }) {
  const scheduleQuery = useClassScheduleQuery({ classId, days: DAYS }, { refetchOnMountOrArgChange: true })
  const days = scheduleQuery.data?.days ?? []
  const slots = useSlotsQuery(classId)
  const subjects = useSubjectsQuery()
  const overrides = useOverridesQuery(
    { classId, from: days[0]?.date ?? '', to: days[days.length - 1]?.date ?? '' },
    { skip: days.length === 0, refetchOnMountOrArgChange: true },
  )
  const [createOverride, createState] = useCreateOverrideMutation()
  const [deleteOverride, deleteState] = useDeleteOverrideMutation()
  const [editing, setEditing] = useState<Editing | null>(null)
  const [confirm, dialog] = useConfirm()

  const subjectName = new Map((subjects.data ?? []).map((s) => [s.id, s.name]))
  const slotById = new Map((slots.data ?? []).map((s) => [s.id, s]))
  const busy = createState.isLoading || deleteState.isLoading
  const error = createState.error ?? deleteState.error

  async function run(action: () => Promise<unknown>) {
    try {
      await action()
      setEditing(null)
    } catch {
      // Текст помилки нижче.
    }
  }

  const cancelSlot = async (date: string, item: ScheduleItem) => {
    const name = subjectName.get(item.subject_id) ?? ''
    if (!(await confirm(t.confirmCancel(name, dayLabel(date))))) return
    void run(() => createOverride({ classId, kind: 'cancel', date, slot_id: item.slot_id! }).unwrap())
  }
  const restore = (overrideId: string) => void run(() => deleteOverride({ classId, overrideId }).unwrap())

  if (scheduleQuery.isLoading) return <p className="text-sm text-muted">{t.loading}</p>
  if (scheduleQuery.isError && !scheduleQuery.data) return <p className="text-sm text-muted">{t.offline}</p>

  return (
    <div className="flex flex-col gap-3">
      {dialog}
      <p className="text-xs text-dim">{t.adminNote}</p>
      {days.map((day) => {
        const cancelled = (overrides.data ?? []).filter((o) => o.kind === 'cancel' && o.date === day.date)
        return (
          <div key={day.date} className="flex flex-col gap-1.5 border-t border-line-soft pt-3">
            <p className="text-sm font-semibold text-parchment">{dayLabel(day.date)}</p>
            {day.items.length === 0 && cancelled.length === 0 && <p className="text-xs text-dim">{t.noLessons}</p>}
            {day.items.map((item, i) => {
              const key = `${item.slot_id ?? item.override_id ?? i}`
              const isEditing =
                editing?.date === day.date && editing.slot?.id === item.slot_id && item.kind === 'regular'
              return (
                <div key={key} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm text-parchment">
                      <span className="text-dim">
                        {hhmm(item.starts_at)}–{hhmm(item.ends_at)}
                      </span>{' '}
                      {subjectName.get(item.subject_id) ?? '—'}
                      {item.kind !== 'regular' && (
                        <span className="ml-1.5 text-xs text-accent">
                          {item.kind === 'replaced' ? t.replaced : t.extra}
                        </span>
                      )}
                    </span>
                    <span className="flex gap-1.5">
                      {item.kind === 'regular' && item.slot_id && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            className={button}
                            onClick={() =>
                              setEditing({
                                date: day.date,
                                slot: {
                                  id: item.slot_id!,
                                  subjectId: item.subject_id,
                                  startsAt: hhmm(item.starts_at),
                                  endsAt: hhmm(item.ends_at),
                                },
                              })
                            }
                          >
                            {t.replace}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            className={`${button} text-danger`}
                            onClick={() => void cancelSlot(day.date, item)}
                          >
                            {t.cancelLesson}
                          </button>
                        </>
                      )}
                      {item.kind !== 'regular' && item.override_id && (
                        <button
                          type="button"
                          disabled={busy}
                          className={button}
                          onClick={() => restore(item.override_id!)}
                        >
                          {item.kind === 'replaced' ? t.restore : t.remove}
                        </button>
                      )}
                    </span>
                  </div>
                  {isEditing && editing.slot && (
                    <LessonForm
                      initial={editing.slot}
                      busy={busy}
                      onCancel={() => setEditing(null)}
                      onSave={(v) =>
                        void run(() =>
                          createOverride({
                            classId,
                            kind: 'replace',
                            date: day.date,
                            slot_id: editing.slot!.id,
                            subject_id: v.subjectId,
                            starts_at: v.startsAt,
                            ends_at: v.endsAt,
                          }).unwrap(),
                        )
                      }
                    />
                  )}
                </div>
              )
            })}
            {cancelled.map((o) => {
              const slot: Slot | undefined = o.slot_id ? slotById.get(o.slot_id) : undefined
              return (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-dim line-through">
                    {slot
                      ? `${hhmm(slot.starts_at)}–${hhmm(slot.ends_at)} ${subjectName.get(slot.subject_id) ?? ''}`
                      : t.cancelledLesson}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="text-xs text-danger">{t.cancelled}</span>
                    <button type="button" disabled={busy} className={button} onClick={() => restore(o.id)}>
                      {t.restore}
                    </button>
                  </span>
                </div>
              )
            })}
            {editing?.date === day.date && !editing.slot ? (
              <LessonForm
                initial={{ subjectId: '', startsAt: '', endsAt: '' }}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={(v) =>
                  void run(() =>
                    createOverride({
                      classId,
                      kind: 'extra',
                      date: day.date,
                      subject_id: v.subjectId,
                      starts_at: v.startsAt,
                      ends_at: v.endsAt,
                    }).unwrap(),
                  )
                }
              />
            ) : (
              <button
                type="button"
                disabled={busy}
                className={`${button} self-start`}
                onClick={() => setEditing({ date: day.date })}
              >
                {t.addLesson}
              </button>
            )}
          </div>
        )
      })}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {getErrorMessage(error)}
        </p>
      )}
    </div>
  )
}
