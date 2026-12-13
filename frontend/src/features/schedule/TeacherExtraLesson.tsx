import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { getErrorMessage } from '@/features/auth/errors'
import { useLessonsQuery } from '@/features/teacher/teacherApi'
import Select from '@/shared/ui/Select'
import { schedule as t } from './content'
import { useCreateExtraLessonMutation } from './scheduleApi'

const button =
  'h-9 rounded-lg border border-line-strong px-3 text-xs font-semibold whitespace-nowrap text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'
const input =
  'h-10 w-full rounded-lg border border-line bg-oil px-2 text-sm text-parchment outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40'

/** Вчитель додає на дату додатковий урок зі своїх опублікованих (час необовʼязковий). */
export default function TeacherExtraLesson({ classId, date }: { classId: string; date: string }) {
  const [open, setOpen] = useState(false)
  const [lessonId, setLessonId] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const lessons = useLessonsQuery()
  const [create, { isLoading, error, reset }] = useCreateExtraLessonMutation()
  const published = (lessons.data ?? []).filter((l) => l.status === 'published')

  function close() {
    setOpen(false)
    setLessonId('')
    setStartsAt('')
    setEndsAt('')
    setFieldError(undefined)
    reset()
  }

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!lessonId) return setFieldError(t.lessonRequired)
    if (Boolean(startsAt) !== Boolean(endsAt)) return setFieldError(t.timePair)
    if (startsAt && endsAt <= startsAt) return setFieldError(t.timeOrder)
    setFieldError(undefined)
    try {
      await create({
        classId,
        date,
        lesson_id: lessonId,
        ...(startsAt ? { starts_at: startsAt, ends_at: endsAt } : {}),
      }).unwrap()
      close()
    } catch {
      // Текст помилки нижче.
    }
  }

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${button} self-start`}>
        {t.addExtra}
      </button>
    )

  const message = fieldError ?? (error ? getErrorMessage(error) : undefined)
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2 rounded-lg bg-surface-2 p-3">
      {published.length === 0 ? (
        <p className="text-xs text-muted">{t.noPublished}</p>
      ) : (
        <Select aria-label={t.lesson} value={lessonId} onChange={(e) => setLessonId(e.target.value)} className={input}>
          <option value="">{t.lessonPlaceholder}</option>
          {published.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </Select>
      )}
      <p className="text-xs text-dim">{t.timeOptional}</p>
      <div className="flex items-center gap-2">
        <input
          type="time"
          aria-label={t.start}
          value={startsAt}
          onChange={(e) => setStartsAt(e.target.value)}
          className={input}
        />
        <span className="text-dim">–</span>
        <input
          type="time"
          aria-label={t.end}
          value={endsAt}
          onChange={(e) => setEndsAt(e.target.value)}
          className={input}
        />
      </div>
      {message && (
        <p role="alert" className="text-xs text-danger">
          {message}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isLoading || published.length === 0}
          className={`${button} border-accent text-accent`}
        >
          {t.save}
        </button>
        <button type="button" onClick={close} className={button}>
          {t.cancelEdit}
        </button>
      </div>
    </form>
  )
}
