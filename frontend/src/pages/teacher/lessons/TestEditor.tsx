import { useState } from 'react'
import type { FormEvent } from 'react'
import iconPlus from '@/assets/admin/plus-16.svg'
import iconCopy from '@/assets/teacher/editor-copy.svg'
import iconTrash from '@/assets/teacher/editor-trash.svg'
import {
  nextPosition,
  useCreateQuestionMutation,
  useDeleteQuestionMutation,
  useDeleteTestMutation,
  useUpdateQuestionMutation,
  useUpdateTestMutation,
} from '@/features/teacher/lessonEditorApi'
import type { LessonOut, QuestionKind, QuestionOut, TestOut } from '@/features/teacher/lessonEditorApi'
import { generateId } from '@/shared/lib/uuid'
import Spinner from '@/shared/ui/Spinner'
import { editor, workspace } from './content'
import {
  dangerButton,
  darkField,
  darkTextarea,
  eyebrow,
  panel,
  primaryButton,
  secondaryButton,
  segment,
  segmentGroup,
} from './styles'
import { useAction } from './useAction'

const t = workspace.test
const WINDOWS = [24, 48, 72] as const
const MAX_OPTIONS = 10

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <p role="alert" className="text-sm font-semibold text-accent">
      {error}
    </p>
  )
}

interface DraftOption {
  id: string
  text: string
  correct: boolean
}

/** id варіантів — короткі ключі (A, B, …): так їх і зберігає сервер (^[A-Za-z0-9_-]{1,16}$). */
function nextOptionId(options: DraftOption[]): string {
  const used = new Set(options.map((o) => o.id))
  for (let i = 0; i < 26; i++) {
    const id = String.fromCharCode(65 + i)
    if (!used.has(id)) return id
  }
  return `O${options.length}`
}

function draftOf(question: QuestionOut | null): {
  kind: QuestionKind
  prompt: string
  points: number
  options: DraftOption[]
} {
  if (!question) {
    return {
      kind: 'single',
      prompt: '',
      points: 1,
      options: [
        { id: 'A', text: '', correct: false },
        { id: 'B', text: '', correct: false },
      ],
    }
  }
  return {
    kind: question.kind,
    prompt: question.prompt,
    points: question.points,
    options: question.options.map((o) => ({ ...o, correct: question.answer_key.includes(o.id) })),
  }
}

/** Перемикач «Тест з вікном»: кнопка з role="switch", велика й зручна для пальця. */
function Switch({
  checked,
  label,
  disabled,
  onChange,
}: {
  checked: boolean
  label: string
  disabled: boolean
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className="flex items-center gap-3 rounded-full focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60"
    >
      <span
        className={`flex h-7 w-12 shrink-0 rounded-full p-1 ${checked ? 'justify-end bg-accent' : 'justify-start bg-line-strong'}`}
      >
        <span className={`size-5 rounded-full ${checked ? 'bg-oil' : 'bg-muted'}`} />
      </span>
      <span className="text-sm leading-5 font-semibold whitespace-nowrap text-parchment">{label}</span>
    </button>
  )
}

/** Вікно тесту й назва: вікно зберігається одразу, назва — кнопкою. */
function TestSettings({ lessonId, test, readOnly }: { lessonId: string; test: TestOut; readOnly: boolean }) {
  const [update] = useUpdateTestMutation()
  const action = useAction()
  const [title, setTitle] = useState(test.title)
  const titleDirty = title.trim() !== test.title

  const patch = (body: Parameters<typeof update>[0]['patch']) =>
    void action.run(() => update({ lessonId, id: test.id, patch: body }).unwrap())

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface-2 p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Switch
          checked={test.window_enabled}
          label={t.window}
          disabled={readOnly || action.busy}
          // Увімкнення без вибраних годин: беремо 48 (середнє з дозволених).
          onChange={() =>
            patch(
              test.window_enabled
                ? { window_enabled: false, window_hours: null }
                : { window_enabled: true, window_hours: 48 },
            )
          }
        />
        {test.window_enabled && (
          <div className="flex flex-wrap items-center gap-3 text-sm leading-5 text-muted">
            {t.windowText}
            <div role="group" aria-label={t.windowText} className={segmentGroup}>
              {WINDOWS.map((h) => (
                <button
                  key={h}
                  type="button"
                  aria-pressed={test.window_hours === h}
                  disabled={readOnly || action.busy}
                  onClick={() => patch({ window_hours: h })}
                  className={segment(test.window_hours === h)}
                >
                  {h}
                </button>
              ))}
            </div>
            {t.hours}
          </div>
        )}
        {action.busy && <Spinner className="text-accent" />}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          patch({ title: title.trim() })
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-xs leading-4 text-dim">
          {t.title}
          <input
            required
            maxLength={200}
            value={title}
            disabled={readOnly || action.busy}
            onChange={(e) => setTitle(e.target.value)}
            className={darkField}
          />
        </label>
        {!readOnly && titleDirty && (
          <button type="submit" disabled={action.busy || !title.trim()} className={secondaryButton}>
            {editor.save}
          </button>
        )}
      </form>
      <ErrorText error={action.error} />
    </div>
  )
}

/** Питання тесту: нове або наявне. Зберігається кнопкою; правильні варіанти позначаються колом. */
function QuestionForm({
  lessonId,
  test,
  question,
  readOnly,
  onSelect,
}: {
  lessonId: string
  test: TestOut
  question: QuestionOut | null
  readOnly: boolean
  onSelect: (questionId: string | 'new' | null) => void
}) {
  const [create] = useCreateQuestionMutation()
  const [update] = useUpdateQuestionMutation()
  const [remove] = useDeleteQuestionMutation()
  const save = useAction()
  const copy = useAction()
  const del = useAction()
  const initial = draftOf(question)
  const [kind, setKind] = useState<QuestionKind>(initial.kind)
  const [prompt, setPrompt] = useState(initial.prompt)
  const [points, setPoints] = useState(initial.points)
  const [options, setOptions] = useState<DraftOption[]>(initial.options)
  // id нового питання фіксуємо до успіху: повтор після обриву мережі не створить дубля.
  const [newId] = useState(generateId)
  const [hint, setHint] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const q = editor.questions

  const touch = () => setSavedAt(null)
  const setOption = (optionId: string, patch: Partial<DraftOption>) => {
    touch()
    setOptions((prev) =>
      prev.map((o) => {
        if (o.id === optionId) return { ...o, ...patch }
        // «Одна відповідь»: позначка іншого варіанта знімає попередню.
        if (patch.correct && kind === 'single') return { ...o, correct: false }
        return o
      }),
    )
  }

  const body = () => {
    const filled = options.filter((o) => o.text.trim())
    return {
      kind,
      prompt: prompt.trim(),
      options: filled.map((o) => ({ id: o.id, text: o.text.trim() })),
      answer_key: filled.filter((o) => o.correct).map((o) => o.id),
      points,
    }
  }

  const validate = (): boolean => {
    const filled = options.filter((o) => o.text.trim())
    const correct = filled.filter((o) => o.correct)
    const problem =
      filled.length < 2
        ? q.needOptions
        : correct.length === 0
          ? q.needCorrect
          : kind === 'single' && correct.length !== 1
            ? q.needOneCorrect
            : null
    setHint(problem)
    return problem === null
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    if (question) {
      if (await save.run(() => update({ lessonId, id: question.id, patch: body() }).unwrap())) setSavedAt(Date.now())
      return
    }
    const ok = await save.run(() =>
      create({ lessonId, testId: test.id, id: newId, position: nextPosition(test.questions), ...body() }).unwrap(),
    )
    if (ok) onSelect(newId)
  }

  const duplicate = async () => {
    if (!question) return
    const id = generateId()
    const ok = await copy.run(() =>
      create({
        lessonId,
        testId: test.id,
        id,
        position: nextPosition(test.questions),
        kind: question.kind,
        prompt: question.prompt,
        options: question.options,
        answer_key: question.answer_key,
        points: question.points,
      }).unwrap(),
    )
    if (ok) onSelect(id)
  }

  const deleteQuestion = async () => {
    if (!question || !window.confirm(t.confirmDeleteQuestion)) return
    if (await del.run(() => remove({ lessonId, id: question.id }).unwrap())) onSelect(null)
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
      <fieldset disabled={readOnly || save.busy} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3 pt-3">
          <label htmlFor="question-prompt" className="text-sm leading-5 font-semibold text-parchment">
            {t.prompt}
          </label>
          <div role="group" aria-label={q.kind} className={segmentGroup}>
            {(['single', 'multiple'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(k)
                  touch()
                  // Зміна типу скидає позначки: інакше «одна відповідь» могла б лишитися з кількома.
                  setOptions((prev) => prev.map((o) => ({ ...o, correct: false })))
                }}
                className={segment(kind === k)}
              >
                {k === 'single' ? t.single : t.multiple}
              </button>
            ))}
          </div>
        </div>
        <textarea
          id="question-prompt"
          required
          maxLength={2000}
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value)
            touch()
          }}
          className={darkTextarea}
        />

        <p className="pt-3 text-sm leading-5 font-semibold text-parchment">
          {t.options} <span className="font-normal text-dim">{t.optionsHint}</span>
        </p>
        <ul className="flex flex-col gap-2">
          {options.map((o, i) => (
            <li key={o.id} className="flex items-center gap-3">
              <button
                type="button"
                role={kind === 'single' ? 'radio' : 'checkbox'}
                aria-checked={o.correct}
                aria-label={t.markCorrect(i + 1)}
                onClick={() => setOption(o.id, { correct: kind === 'single' ? true : !o.correct })}
                className={`flex size-6 shrink-0 items-center justify-center border-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                  kind === 'single' ? 'rounded-full' : 'rounded-md'
                } ${o.correct ? 'border-safe' : 'border-line-strong'}`}
              >
                {o.correct && (
                  <span className={`size-3 bg-safe ${kind === 'single' ? 'rounded-full' : 'rounded-sm'}`} />
                )}
              </button>
              <input
                aria-label={q.option(i + 1)}
                placeholder={q.option(i + 1)}
                maxLength={1000}
                value={o.text}
                onChange={(e) => setOption(o.id, { text: e.target.value })}
                className={`h-12 min-w-0 flex-1 rounded-[10px] border bg-surface px-4 text-[15px] text-parchment placeholder:text-dim focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                  o.correct ? 'border-safe/60' : 'border-line'
                }`}
              />
              {o.correct && (
                <span className="hidden shrink-0 text-xs leading-4 font-semibold text-safe sm:inline">{t.correct}</span>
              )}
              {!readOnly && (
                <button
                  type="button"
                  aria-label={t.removeOption(i + 1)}
                  disabled={options.length <= 2}
                  onClick={() => {
                    touch()
                    setOptions((prev) => prev.filter((x) => x.id !== o.id))
                  }}
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-30"
                >
                  <img src={iconTrash} alt="" width={16} height={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {!readOnly && options.length < MAX_OPTIONS && (
          <button
            type="button"
            onClick={() => {
              touch()
              setOptions((prev) => [...prev, { id: nextOptionId(prev), text: '', correct: false }])
            }}
            className="flex h-12 items-center gap-2 self-start rounded-[10px] border border-dashed border-line-strong px-4 text-sm leading-5 font-semibold text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            <img src={iconPlus} alt="" width={16} height={16} />
            {t.addOption}
          </button>
        )}

        <label className="flex w-28 flex-col gap-1.5 pt-3 text-xs leading-4 text-dim">
          {t.points}
          <input
            type="number"
            min={1}
            max={100}
            value={points}
            onChange={(e) => {
              setPoints(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
              touch()
            }}
            className={darkField}
          />
        </label>
      </fieldset>

      <ErrorText error={hint ?? save.error ?? copy.error ?? del.error} />

      {!readOnly && (
        <div className="flex flex-col-reverse gap-3 pt-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-2">
            {question && (
              <button type="button" disabled={copy.busy} onClick={() => void duplicate()} className={secondaryButton}>
                {copy.busy ? <Spinner /> : <img src={iconCopy} alt="" width={16} height={16} />}
                {t.duplicate}
              </button>
            )}
            {question && (
              <button type="button" disabled={del.busy} onClick={() => void deleteQuestion()} className={dangerButton}>
                {del.busy && <Spinner />}
                {t.deleteQuestion}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            {savedAt && (
              <span role="status" className="text-sm text-safe">
                {t.saved}
              </span>
            )}
            <button type="submit" disabled={save.busy || !prompt.trim()} className={`${primaryButton} h-12`}>
              {save.busy && <Spinner />}
              {question ? t.save : t.create}
            </button>
          </div>
        </div>
      )}
    </form>
  )
}

/** Центральна колонка для тесту: перемикач питань, вікно тесту й редактор вибраного питання. */
export default function TestEditor({
  lesson,
  test,
  questionId,
  readOnly,
  onSelectQuestion,
  onDeleted,
}: {
  lesson: LessonOut
  test: TestOut
  questionId: string | 'new' | null
  readOnly: boolean
  onSelectQuestion: (questionId: string | 'new' | null) => void
  onDeleted: () => void
}) {
  const [remove] = useDeleteTestMutation()
  const del = useAction()
  const questions = [...test.questions].sort((a, b) => a.position - b.position)
  // Нічого не вибрано: перше питання, а якщо питань немає — нове.
  const current = questionId === 'new' ? null : (questions.find((x) => x.id === questionId) ?? questions[0] ?? null)
  const editingNew = questionId === 'new' || (!current && !readOnly)
  const index = current ? questions.indexOf(current) + 1 : questions.length + 1

  const deleteTest = async () => {
    if (!window.confirm(t.confirmDelete)) return
    if (await del.run(() => remove({ lessonId: lesson.id, id: test.id }).unwrap())) onDeleted()
  }

  const pill = (active: boolean) =>
    `flex size-8 items-center justify-center rounded-lg text-xs leading-4 font-bold focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
      active ? 'bg-accent text-oil' : 'border border-line bg-surface-2 text-muted hover:text-parchment'
    }`

  return (
    <section aria-labelledby="test-eyebrow" className={`${panel} gap-2 md:p-7`}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <p id="test-eyebrow" className={eyebrow}>
          {editingNew ? `${test.title} · ${t.newQuestion}` : t.eyebrow(index, questions.length)}
        </p>
        <div role="group" aria-label={t.prompt} className="flex flex-wrap gap-1">
          {questions.map((x, i) => (
            <button
              key={x.id}
              type="button"
              aria-label={t.question(i + 1)}
              aria-pressed={!editingNew && current?.id === x.id}
              onClick={() => onSelectQuestion(x.id)}
              className={pill(!editingNew && current?.id === x.id)}
            >
              {i + 1}
            </button>
          ))}
          {!readOnly && (
            <button
              type="button"
              aria-label={t.addQuestion}
              aria-pressed={editingNew}
              onClick={() => onSelectQuestion('new')}
              className={pill(editingNew)}
            >
              +
            </button>
          )}
        </div>
      </div>

      <TestSettings key={test.id} lessonId={lesson.id} test={test} readOnly={readOnly} />

      {editingNew || current ? (
        <QuestionForm
          // Нове питання й кожне наявне — окремий стан форми.
          key={editingNew ? `new-${test.id}` : current?.id}
          lessonId={lesson.id}
          test={test}
          question={editingNew ? null : current}
          readOnly={readOnly}
          onSelect={onSelectQuestion}
        />
      ) : (
        <p className="pt-3 text-sm text-dim">{editor.questions.empty}</p>
      )}

      {!readOnly && (
        <div className="flex border-t border-line-soft pt-5">
          <button type="button" disabled={del.busy} onClick={() => void deleteTest()} className={dangerButton}>
            {del.busy && <Spinner />}
            {t.delete}
          </button>
        </div>
      )}
      <ErrorText error={del.error} />
    </section>
  )
}
