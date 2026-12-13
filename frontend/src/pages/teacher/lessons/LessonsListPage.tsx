import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { skipToken } from '@reduxjs/toolkit/query/react'
import iconPlus from '@/assets/admin/plus-dark.svg'
import iconCopy from '@/assets/teacher/editor-copy.svg'
import iconCalendar from '@/assets/teacher/lessons-calendar.svg'
import iconSearch from '@/assets/teacher/lessons-search.svg'
import iconSize from '@/assets/teacher/lessons-size.svg'
import iconPencil from '@/assets/teacher/editor-pencil.svg'
import iconWarn from '@/assets/teacher/editor-warn.svg'
import { usePackManifestQuery } from '@/features/packs/packsApi'
import { errorMessage, useCreateLessonMutation, useLessonQuery } from '@/features/teacher/lessonEditorApi'
import {
  useClassesQuery,
  useClassScheduleQuery,
  useLessonsQuery,
  useSchoolLessonsQuery,
  useSubjectsQuery,
} from '@/features/teacher/teacherApi'
import type { ClassSchedule, LessonSummary, ScheduleItem } from '@/features/teacher/teacherApi'
import { bytesLabel } from '@/pages/settings/content'
import { matchesSearch } from '@/shared/lib/search'
import { generateId } from '@/shared/lib/uuid'
import Spinner from '@/shared/ui/Spinner'
import Select from '@/shared/ui/Select'
import TeacherHeader from '../sections/TeacherHeader'
import TeacherSidebar from '../sections/TeacherSidebar'
import TeacherTabs from '../sections/TeacherTabs'
import { guideSteps, lessonsList as t, newLesson } from './content'
import { eyebrow, field, panel, primaryButton, secondaryButton, segment, segmentGroup } from './styles'
import { useCopyLesson } from './useCopyLesson'

/** Скільки днів наперед сервер збирає «Рюкзак»: урок у розкладі в цьому вікні потрапляє учням. */
const DAYS = 7
/** Ліміт пакета на день (бекенд PACK_MAX_DAY_BYTES). */
const PACK_DAY_LIMIT_BYTES = 50 * 1024 * 1024

type Filter = 'all' | 'published' | 'drafts' | 'backpack'

const LAST_SUBJECT = 'teacher.lastSubject'

function lastSubject(): string {
  try {
    return localStorage.getItem(LAST_SUBJECT) ?? ''
  } catch {
    return ''
  }
}

function NewLessonForm({ onCancel }: { onCancel: () => void }) {
  const { data: subjects } = useSubjectsQuery()
  const [create, { isLoading }] = useCreateLessonMutation()
  const navigate = useNavigate()
  // Предмет за замовчуванням — останній обраний (або єдиний): на один вибір менше.
  const [picked, setPicked] = useState(lastSubject)
  const list = subjects ?? []
  const subjectId = list.some((s) => s.id === picked) ? picked : list.length === 1 ? (list[0]?.id ?? '') : ''
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  // id уроку створюємо один раз на форму: повторне натискання після обриву мережі не дасть дубля.
  const [id] = useState(generateId)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await create({
        id,
        subject_id: subjectId,
        title: title.trim(),
        shelter_part: '',
        main_part: '',
        grade: null,
      }).unwrap()
      try {
        localStorage.setItem(LAST_SUBJECT, subjectId)
      } catch {
        // Без сховища просто не запамʼятаємо.
      }
      navigate(`/teacher/lessons/${id}`)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="flex flex-col gap-4 rounded-[22px] border border-accent/40 bg-surface-2 p-5 md:p-6"
    >
      <h2 className="font-heading text-xl leading-7 text-parchment">{newLesson.title}</h2>
      <label className="flex flex-col gap-1 text-sm text-muted">
        {newLesson.subject}
        <Select required value={subjectId} onChange={(e) => setPicked(e.target.value)} className={field}>
          <option value="" disabled>
            {newLesson.chooseSubject}
          </option>
          {(subjects ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-sm text-muted">
        {newLesson.name}
        <input
          required
          autoFocus
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={newLesson.namePlaceholder}
          className={field}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-semibold text-accent">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2 md:flex-row">
        <button type="submit" disabled={isLoading || !subjectId || !title.trim()} className={primaryButton}>
          {isLoading && <Spinner />}
          {isLoading ? newLesson.creating : newLesson.submit}
        </button>
        <button type="button" onClick={onCancel} disabled={isLoading} className={secondaryButton}>
          {newLesson.cancel}
        </button>
      </div>
    </form>
  )
}

function hhmm(time: string | null): string {
  return time ? time.slice(0, 5) : '—'
}

/** «2026-11-20» → «пт», без зсуву поясом. */
function weekdayShort(date: string): string {
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString('uk-UA', { weekday: 'short' })
  return day.charAt(0).toUpperCase() + day.slice(1)
}

/** Найближчий ще не минулий слот розкладу, куди призначено урок. */
function nextSlot(schedule: ClassSchedule | undefined, lessonId: string, now: number) {
  for (const day of schedule?.days ?? []) {
    for (const item of day.items) {
      if (item.lesson_id !== lessonId) continue
      const end = item.ends_at_utc ? Date.parse(item.ends_at_utc) : Infinity
      if (end > now) return { date: day.date, item }
    }
  }
  return null
}

function LessonCard({
  lesson,
  subject,
  slot,
  className,
  inBackpack,
  copy,
}: {
  lesson: LessonSummary
  subject: string
  slot: { date: string; item: ScheduleItem } | null
  className: string | null
  inBackpack: boolean
  copy: CopyLesson
}) {
  // Модулі, тест і розмір є лише в повному уроці; RTK Query кешує запит, тож редактор відкриється миттєво.
  const { data: full } = useLessonQuery(lesson.id)
  const published = lesson.status === 'published'
  const test = full?.tests[0]
  const testLabel = !full
    ? null
    : test
      ? test.window_enabled && test.window_hours
        ? t.testWindow(test.window_hours)
        : t.test
      : t.noTest

  return (
    <li className="flex flex-col rounded-[22px] border border-line bg-surface">
      <Link
        to={`/teacher/lessons/${lesson.id}`}
        className="flex flex-1 flex-col gap-2 rounded-t-[22px] p-5 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="truncate text-xs leading-4 text-dim">{subject}</span>
          <span
            className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] leading-4 font-bold ${
              published ? 'bg-safe/15 text-safe' : 'bg-line-soft text-muted'
            }`}
          >
            {t.status(published, lesson.version)}
          </span>
        </span>
        <span className="font-heading text-xl leading-[25px] tracking-[-0.2px] text-parchment">{lesson.title}</span>
        <span className="min-h-5 text-sm leading-5 text-muted">
          {full ? [t.modules(full.modules.length), testLabel].join(' · ') : ''}
        </span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs leading-4 text-dim">
          {full && (
            <span className="flex items-center gap-1.5">
              <img src={iconSize} alt="" width={16} height={16} />
              {bytesLabel(full.size_bytes)}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <img src={iconCalendar} alt="" width={16} height={16} />
            {slot && className ? t.slot(weekdayShort(slot.date), hhmm(slot.item.starts_at), className) : t.notScheduled}
          </span>
        </span>
      </Link>
      <div className="flex items-center justify-between gap-3 border-t border-line-soft px-5 py-3">
        <span className={`text-xs leading-4 ${inBackpack ? 'font-semibold text-accent' : 'text-dim'}`}>
          {inBackpack ? t.inBackpack : t.notInBackpack}
        </span>
        <div className="flex items-center gap-1">
          <CopyButton lesson={lesson} copy={copy} />
          <Link
            to={`/teacher/lessons/${lesson.id}`}
            aria-label={`${t.edit}: ${lesson.title}`}
            className="flex size-9 items-center justify-center rounded-lg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            <img src={iconPencil} alt="" width={16} height={16} />
          </Link>
        </div>
      </div>
      {copy.error?.id === lesson.id && (
        <p role="alert" className="px-5 pb-3 text-xs font-semibold text-accent">
          {copy.error.message}
        </p>
      )}
    </li>
  )
}

type CopyLesson = ReturnType<typeof useCopyLesson>

/** Копія уроку в нову чернетку (свого чи колеги). */
function CopyButton({ lesson, copy }: { lesson: LessonSummary; copy: CopyLesson }) {
  const busy = copy.busyId === lesson.id
  return (
    <button
      type="button"
      title={t.copyHint}
      disabled={copy.busyId !== null}
      onClick={() => void copy.run(lesson)}
      className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs leading-4 font-semibold text-muted hover:bg-surface-2 hover:text-parchment focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-50"
    >
      {busy ? <Spinner /> : <img src={iconCopy} alt="" width={16} height={16} />}
      {busy ? t.copying : t.copy}
    </button>
  )
}

/** Опублікований урок колеги зі школи: лише копіювати собі. */
function ColleagueCard({ lesson, subject, copy }: { lesson: LessonSummary; subject: string; copy: CopyLesson }) {
  return (
    <li className="flex flex-col rounded-[22px] border border-line bg-surface">
      <div className="flex flex-1 flex-col gap-2 p-5">
        <span className="truncate text-xs leading-4 text-dim">{subject}</span>
        <span className="font-heading text-xl leading-[25px] tracking-[-0.2px] text-parchment">{lesson.title}</span>
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-line-soft px-5 py-3">
        {copy.error?.id === lesson.id && (
          <p role="alert" className="flex-1 text-xs font-semibold text-accent">
            {copy.error.message}
          </p>
        )}
        <CopyButton lesson={lesson} copy={copy} />
      </div>
    </li>
  )
}

/** Рядок «Рюкзака на завтра»: розмір уроку з повного уроку (кешується). */
function TomorrowRow({ item, title, subject }: { item: ScheduleItem; title: string | null; subject: string }) {
  const { data } = useLessonQuery(item.lesson_id ?? skipToken)
  return (
    <li className="flex items-center gap-4 border-t border-line-soft py-3 first:border-t-0">
      <span className="w-10 shrink-0 text-xs leading-4 text-dim">{hhmm(item.starts_at)}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-xs leading-4 text-dim">{subject}</span>
        <span className={`truncate text-sm leading-5 font-semibold ${title ? 'text-parchment' : 'text-accent'}`}>
          {title ?? t.tomorrow.unassigned}
        </span>
      </span>
      {data && <span className="shrink-0 text-xs leading-4 text-dim">{bytesLabel(data.size_bytes)}</span>}
    </li>
  )
}

export default function LessonsListPage() {
  const lessons = useLessonsQuery(undefined, { refetchOnMountOrArgChange: true })
  const { data: subjects } = useSubjectsQuery()
  const { data: classes } = useClassesQuery()
  const teacherClass = classes?.[0] ?? null
  const schedule = useClassScheduleQuery(teacherClass ? { classId: teacherClass.id, days: DAYS } : skipToken, {
    refetchOnMountOrArgChange: true,
  })
  const manifest = usePackManifestQuery(teacherClass?.id ?? skipToken, { refetchOnMountOrArgChange: true })
  const { data: colleagues } = useSchoolLessonsQuery()
  const copy = useCopyLesson()
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [subject, setSubject] = useState<string | null>(null)
  // Пошук в адресі (?q=): після переходу в урок і назад він лишається.
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const setQuery = (value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set('q', value)
        else next.delete('q')
        return next
      },
      { replace: true },
    )
  // Час фіксуємо при відкритті: «найближчий слот» не стрибає посеред перегляду.
  const [now] = useState(() => Date.now())

  const subjectName = new Map((subjects ?? []).map((s) => [s.id, s.name]))
  const lessonTitle = new Map((lessons.data ?? []).map((l) => [l.id, l.title]))
  const packDates = new Set((manifest.data?.packs ?? []).map((p) => p.pack_date))

  // «У Рюкзаку» — опубліковано й призначено на день, пакет якого вже зібрано для учнів.
  const rows = (lessons.data ?? []).map((lesson) => {
    const slot = nextSlot(schedule.data, lesson.id, now)
    const inBackpack =
      lesson.status === 'published' &&
      (schedule.data?.days ?? []).some(
        (day) => packDates.has(day.date) && day.items.some((i) => i.lesson_id === lesson.id),
      )
    return { lesson, slot, inBackpack }
  })
  const counts: Record<Filter, number> = {
    all: rows.length,
    published: rows.filter((r) => r.lesson.status === 'published').length,
    drafts: rows.filter((r) => r.lesson.status === 'draft').length,
    backpack: rows.filter((r) => r.inBackpack).length,
  }
  const subjectIds = [...new Set(rows.map((r) => r.lesson.subject_id))]
  const inSearch = (l: LessonSummary) => matchesSearch(query, l.title, subjectName.get(l.subject_id))
  const visible = rows.filter(
    (r) =>
      (filter === 'all' ||
        (filter === 'published' && r.lesson.status === 'published') ||
        (filter === 'drafts' && r.lesson.status === 'draft') ||
        (filter === 'backpack' && r.inBackpack)) &&
      (!subject || r.lesson.subject_id === subject) &&
      inSearch(r.lesson),
  )
  // Уроки колег: той самий пошук і предмет; фільтр статусу стосується лише своїх.
  const theirs = (colleagues ?? []).filter((l) => inSearch(l) && (!subject || l.subject_id === subject))
  const resetFilters = () => {
    setQuery('')
    setFilter('all')
    setSubject(null)
  }

  // Наступний навчальний день після сьогодні й незаповнені слоти сьогодні.
  const today = new Date(now).toLocaleDateString('sv-SE')
  const nextDay = (schedule.data?.days ?? []).find((day) => day.date > today && day.items.length > 0)
  const nextPack = nextDay ? manifest.data?.packs.find((p) => p.pack_date === nextDay.date) : undefined
  const tomorrowKey = new Date(now + 86_400_000).toLocaleDateString('sv-SE')
  const gaps = (schedule.data?.days.find((day) => day.date === today)?.items ?? []).filter(
    (item) => !item.lesson_id && item.starts_at_utc && Date.parse(item.starts_at_utc) > now,
  )

  const chip = (active: boolean) =>
    `flex h-10 shrink-0 items-center rounded-full border px-4 text-sm leading-5 font-semibold focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
      active ? 'border-accent bg-surface-2 text-accent' : 'border-line text-parchment hover:bg-surface'
    }`

  return (
    <div className="flex min-h-screen">
      <TeacherSidebar activeId="lessons" />
      <div className="flex min-w-0 flex-1 flex-col">
        <TeacherHeader />
        <main className="flex flex-col gap-5 px-5 pt-6 pb-24 md:px-8 md:pb-8 xl:gap-6 xl:px-10 xl:py-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col">
              <h1 className="font-heading text-2xl leading-[30px] tracking-[-0.24px] text-parchment xl:text-[28px] xl:leading-[35px]">
                {t.title}
              </h1>
              <p className="text-sm leading-5 text-dim">{t.subtitle(rows.length, teacherClass?.name ?? null)}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative sm:w-60">
                <img
                  src={iconSearch}
                  alt=""
                  width={16}
                  height={16}
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
                />
                <input
                  type="search"
                  aria-label={t.search}
                  placeholder={t.search}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setQuery('')
                  }}
                  className="h-12 w-full rounded-[10px] border border-line bg-surface pr-4 pl-9 text-sm text-parchment placeholder:text-dim focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
                />
              </div>
              {!creating && (
                <button type="button" onClick={() => setCreating(true)} className={`${primaryButton} h-12`}>
                  <img src={iconPlus} alt="" width={18} height={18} />
                  {t.create}
                </button>
              )}
            </div>
          </div>

          {creating && <NewLessonForm onCancel={() => setCreating(false)} />}

          <div className="flex min-w-0 flex-col gap-3">
            <div role="group" aria-label={t.filters.all} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {(['all', 'published', 'drafts', 'backpack'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={chip(filter === id)}
                >
                  {t.count(t.filters[id], counts[id])}
                </button>
              ))}
            </div>
            {subjectIds.length > 1 && (
              <div
                role="group"
                aria-label={t.allSubjects}
                className={`${segmentGroup} max-w-full self-start overflow-x-auto`}
              >
                {[null, ...subjectIds].map((id) => (
                  <button
                    key={id ?? 'all'}
                    type="button"
                    aria-pressed={subject === id}
                    onClick={() => setSubject(id)}
                    className={`${segment(subject === id)} whitespace-nowrap`}
                  >
                    {id ? (subjectName.get(id) ?? '—') : t.allSubjects}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start xl:gap-6">
            <div className="flex min-w-0 flex-col gap-6">
              {lessons.data && lessons.data.length === 0 && !creating ? (
                <section className={`${panel} gap-4 border-accent/40 md:p-6`}>
                  <h2 className="font-heading text-xl leading-7 text-parchment">{t.emptyTitle}</h2>
                  <p className="text-sm text-muted">{t.emptyText}</p>
                  {theirs.length > 0 && <p className="text-sm text-muted">{t.emptyColleagues}</p>}
                  <ol className="grid gap-3 md:grid-cols-3">
                    {guideSteps.map((step, i) => (
                      <li key={step.title} className="flex flex-col gap-1 rounded-2xl border border-line-soft bg-surface-2 p-4">
                        <p className={eyebrow}>{i + 1}</p>
                        <p className="text-[17px] font-semibold text-parchment">{step.title}</p>
                        <p className="text-sm text-muted">{step.text}</p>
                      </li>
                    ))}
                  </ol>
                  <button type="button" onClick={() => setCreating(true)} className={`${primaryButton} self-start`}>
                    {t.create}
                  </button>
                </section>
              ) : !lessons.data || lessons.data.length === 0 ? (
                <p role="status" className="text-sm text-muted">
                  {lessons.isLoading ? t.loading : lessons.isError ? t.offline : ''}
                </p>
              ) : visible.length === 0 ? (
                <div role="status" className="flex flex-wrap items-center gap-3">
                  <p className="text-sm text-muted">{t.nothingFound}</p>
                  <button type="button" onClick={resetFilters} className={secondaryButton}>
                    {t.clearSearch}
                  </button>
                </div>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
                  {visible.map(({ lesson, slot, inBackpack }) => (
                    <LessonCard
                      key={lesson.id}
                      lesson={lesson}
                      subject={subjectName.get(lesson.subject_id) ?? '—'}
                      slot={slot}
                      className={teacherClass?.name ?? null}
                      inBackpack={inBackpack}
                      copy={copy}
                    />
                  ))}
                </ul>
              )}

              {theirs.length > 0 && (
                <section aria-labelledby="colleagues-title" className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <h2 id="colleagues-title" className="font-heading text-xl leading-7 text-parchment">
                      {t.colleaguesTitle}
                    </h2>
                    <p className="text-sm text-dim">{t.colleaguesHint}</p>
                  </div>
                  <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
                    {theirs.map((lesson) => (
                      <ColleagueCard
                        key={lesson.id}
                        lesson={lesson}
                        subject={subjectName.get(lesson.subject_id) ?? '—'}
                        copy={copy}
                      />
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className="flex flex-col gap-5">
              {nextDay && (
                <section aria-labelledby="tomorrow-title" className={`${panel} gap-3 p-6`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h2
                      id="tomorrow-title"
                      className="font-heading text-[22px] leading-7 tracking-[-0.22px] text-parchment"
                    >
                      {nextDay.date === tomorrowKey ? t.tomorrow.title : t.tomorrow.titleOn(weekdayShort(nextDay.date))}
                    </h2>
                    <span className="shrink-0 text-xs leading-4 text-dim">
                      {new Date(`${nextDay.date}T12:00:00Z`).toLocaleDateString('uk-UA', {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                  </div>
                  <ul className="flex flex-col">
                    {nextDay.items.map((item) => (
                      <TomorrowRow
                        key={`${item.slot_id ?? item.override_id}-${item.starts_at}`}
                        item={item}
                        title={item.lesson_id ? (lessonTitle.get(item.lesson_id) ?? null) : null}
                        subject={[subjectName.get(item.subject_id), teacherClass?.name].filter(Boolean).join(' · ')}
                      />
                    ))}
                  </ul>
                  <div className="flex items-end justify-between gap-3 border-t border-line-soft pt-4">
                    <span className="text-sm leading-5 text-muted">{t.tomorrow.total}</span>
                    <span className="flex items-baseline gap-1">
                      <span className="font-heading text-2xl leading-8 text-parchment">
                        {nextPack ? bytesLabel(nextPack.size_bytes) : '—'}
                      </span>
                      <span className="text-sm leading-5 text-dim">{t.tomorrow.limit}</span>
                    </span>
                  </div>
                  <span className="block h-2 rounded-full bg-line-soft" aria-hidden="true">
                    <span
                      className="block h-2 rounded-full bg-accent"
                      style={{
                        width: `${nextPack ? Math.max(2, Math.min(100, (nextPack.size_bytes / PACK_DAY_LIMIT_BYTES) * 100)) : 0}%`,
                      }}
                    />
                  </span>
                  <p className="text-xs leading-4 text-dim">{nextPack ? t.tomorrow.note : t.tomorrow.notBuilt}</p>
                </section>
              )}

              {gaps.map((item) => (
                <section
                  key={`${item.slot_id}-${item.starts_at}`}
                  role="status"
                  className="flex gap-3 rounded-[22px] border border-accent/40 bg-surface p-5"
                >
                  <img src={iconWarn} alt="" width={20} height={20} className="mt-0.5 shrink-0" />
                  <div className="flex flex-col gap-1">
                    <p className="text-sm leading-5 font-semibold text-parchment">
                      {t.gap.title(hhmm(item.starts_at))}
                    </p>
                    <p className="text-xs leading-4 text-dim">{t.gap.text}</p>
                    <Link
                      to="/teacher/schedule"
                      className="self-start rounded pt-1 text-sm leading-5 font-semibold text-parchment hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
                    >
                      {t.gap.open}
                    </Link>
                  </div>
                </section>
              ))}
            </aside>
          </div>
        </main>
      </div>
      <TeacherTabs activeId="lessons" />
    </div>
  )
}
