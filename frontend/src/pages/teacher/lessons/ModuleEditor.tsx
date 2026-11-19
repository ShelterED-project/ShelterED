import { useState } from 'react'
import type { FormEvent } from 'react'
import iconTrash from '@/assets/teacher/editor-trash.svg'
import {
  nextPosition,
  useCreateCardMutation,
  useDeleteCardMutation,
  useDeleteModuleMutation,
  useUpdateCardMutation,
  useUpdateModuleMutation,
} from '@/features/teacher/lessonEditorApi'
import type { CardOut, LessonOut, ModuleOut, ModulePart } from '@/features/teacher/lessonEditorApi'
import { generateId } from '@/shared/lib/uuid'
import Spinner from '@/shared/ui/Spinner'
import { editor, workspace } from './content'
import { moduleNumber, partModules } from './lessonStructure'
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

const t = workspace.module

function cardText(c: CardOut): string {
  return typeof c.body.text === 'string' ? c.body.text : ''
}

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <p role="alert" className="text-sm font-semibold text-accent">
      {error}
    </p>
  )
}

/** Текстова картка: редагується на місці, «Зберегти» зʼявляється, коли текст змінено. */
function CardEditor({
  lessonId,
  item,
  index,
  readOnly,
}: {
  lessonId: string
  item: CardOut
  index: number
  readOnly: boolean
}) {
  const [update] = useUpdateCardMutation()
  const [remove] = useDeleteCardMutation()
  const save = useAction()
  const del = useAction()
  const [text, setText] = useState(() => cardText(item))
  const dirty = text.trim() !== cardText(item)
  const label = `${workspace.structure.kinds[item.kind] ?? item.kind} ${index + 1}`

  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className={eyebrow}>{label}</span>
        {!readOnly && (
          <button
            type="button"
            aria-label={`${editor.delete}: ${label}`}
            disabled={del.busy}
            onClick={() => void del.run(() => remove({ lessonId, id: item.id }).unwrap())}
            className="flex size-10 items-center justify-center rounded-lg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-50"
          >
            {del.busy ? <Spinner /> : <img src={iconTrash} alt="" width={16} height={16} />}
          </button>
        )}
      </div>
      {item.kind === 'text' ? (
        <textarea
          aria-label={label}
          value={text}
          disabled={readOnly || save.busy}
          onChange={(e) => setText(e.target.value)}
          className={darkTextarea}
        />
      ) : (
        <p className="rounded-[12px] border border-line-soft p-3 text-sm text-dim">{editor.cards.nonText}</p>
      )}
      {!readOnly && dirty && (
        <button
          type="button"
          disabled={save.busy || !text.trim()}
          onClick={() => void save.run(() => update({ lessonId, id: item.id, text: text.trim() }).unwrap())}
          className={`${secondaryButton} self-start`}
        >
          {save.busy && <Spinner />}
          {save.busy ? editor.saving : editor.save}
        </button>
      )}
      <ErrorText error={save.error ?? del.error} />
    </li>
  )
}

function AddCard({ lessonId, module, autoFocus }: { lessonId: string; module: ModuleOut; autoFocus: boolean }) {
  const [create] = useCreateCardMutation()
  const { busy, error, run } = useAction()
  const [text, setText] = useState('')
  // id нової картки фіксуємо до успіху: повтор після обриву мережі не створить дубля.
  const [id, setId] = useState(generateId)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const ok = await run(() =>
      create({ lessonId, moduleId: module.id, id, position: nextPosition(module.cards), text: text.trim() }).unwrap(),
    )
    if (ok) {
      setText('')
      setId(generateId())
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="flex flex-col gap-2 rounded-[14px] border border-dashed border-line-strong p-3"
    >
      <textarea
        aria-label={editor.cards.add}
        placeholder={editor.cards.placeholder}
        value={text}
        disabled={busy}
        // Прийшли з «+ картка» в структурі: одразу писати.
        autoFocus={autoFocus}
        onChange={(e) => setText(e.target.value)}
        className={darkTextarea}
      />
      <button type="submit" disabled={busy || !text.trim()} className={`${secondaryButton} self-start`}>
        {busy && <Spinner />}
        {editor.cards.add}
      </button>
      <ErrorText error={error} />
    </form>
  )
}

/** Центральна колонка для модуля: назва, тривалість, частина уроку й картки. */
export default function ModuleEditor({
  lesson,
  module,
  addCard,
  readOnly,
  onDeleted,
}: {
  lesson: LessonOut
  module: ModuleOut
  addCard: boolean
  readOnly: boolean
  onDeleted: () => void
}) {
  const [update] = useUpdateModuleMutation()
  const [remove] = useDeleteModuleMutation()
  const save = useAction()
  const del = useAction()
  const [title, setTitle] = useState(module.title)
  const [minutes, setMinutes] = useState(module.duration_min)
  const [part, setPart] = useState<ModulePart>(module.part)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const cards = [...module.cards].sort((a, b) => a.position - b.position)
  const dirty = title.trim() !== module.title || minutes !== module.duration_min || part !== module.part
  const partLabel = (p: ModulePart) => (p === 'shelter' ? workspace.structure.shelter : workspace.structure.main)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const patch: Parameters<typeof update>[0]['patch'] = {}
    if (title.trim() !== module.title) patch.title = title.trim()
    if (minutes !== module.duration_min) patch.duration_min = minutes
    // Інша частина — у кінець її списку: позиції в межах частини унікальні.
    if (part !== module.part) {
      patch.part = part
      patch.position = nextPosition(partModules(lesson, part))
    }
    if (await save.run(() => update({ lessonId: lesson.id, id: module.id, patch }).unwrap())) setSavedAt(Date.now())
  }

  const deleteModule = async () => {
    if (!window.confirm(t.confirmDelete)) return
    if (await del.run(() => remove({ lessonId: lesson.id, id: module.id }).unwrap())) onDeleted()
  }

  return (
    <section aria-labelledby="module-title" className={`${panel} gap-5 md:p-7`}>
      <p className={eyebrow}>{t.eyebrow(moduleNumber(lesson, module.id), partLabel(module.part))}</p>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <fieldset disabled={readOnly || save.busy} className="flex flex-col gap-4">
          <label className="flex flex-col gap-2 text-sm leading-5 font-semibold text-parchment">
            {editor.modules.name}
            <input
              id="module-title"
              required
              maxLength={200}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                setSavedAt(null)
              }}
              className={`${darkField} h-12 px-4 text-[15px] font-normal`}
            />
          </label>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex w-28 flex-col gap-1.5 text-xs leading-4 text-dim">
              {editor.modules.minutes}
              <input
                type="number"
                min={1}
                max={10}
                required
                value={minutes}
                onChange={(e) => {
                  setMinutes(Math.min(10, Math.max(1, Number(e.target.value) || 1)))
                  setSavedAt(null)
                }}
                className={darkField}
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs leading-4 text-dim">{t.part}</span>
              <div role="group" aria-label={t.part} className={segmentGroup}>
                {(['shelter', 'main'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={part === p}
                    onClick={() => {
                      setPart(p)
                      setSavedAt(null)
                    }}
                    className={segment(part === p)}
                  >
                    {partLabel(p)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </fieldset>
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={save.busy || !dirty || !title.trim()} className={primaryButton}>
              {save.busy && <Spinner />}
              {save.busy ? editor.saving : t.save}
            </button>
            {savedAt && !dirty && (
              <span role="status" className="text-sm text-safe">
                {editor.saved}
              </span>
            )}
          </div>
        )}
        <ErrorText error={save.error} />
      </form>

      <div className="flex flex-col gap-3 border-t border-line-soft pt-5">
        <p className="text-sm leading-5 font-semibold text-parchment">
          {t.cards} <span className="font-normal text-dim">· {t.cardsHint}</span>
        </p>
        {cards.length === 0 && <p className="text-sm text-dim">{editor.cards.empty}</p>}
        <ul className="flex flex-col gap-4">
          {cards.map((c, i) => (
            // key з текстом: після збереження на сервері поле підхоплює нове значення.
            <CardEditor key={`${c.id}-${cardText(c)}`} lessonId={lesson.id} item={c} index={i} readOnly={readOnly} />
          ))}
        </ul>
        {!readOnly && <AddCard key={module.id} lessonId={lesson.id} module={module} autoFocus={addCard} />}
      </div>

      {!readOnly && (
        <div className="flex border-t border-line-soft pt-5">
          <button type="button" disabled={del.busy} onClick={() => void deleteModule()} className={dangerButton}>
            {del.busy && <Spinner />}
            {t.delete}
          </button>
        </div>
      )}
      <ErrorText error={del.error} />
    </section>
  )
}
