import iconPlus from '@/assets/admin/plus-16.svg'
import iconCard from '@/assets/teacher/editor-card.svg'
import iconPencil from '@/assets/teacher/editor-pencil.svg'
import iconTest from '@/assets/teacher/editor-test.svg'
import iconVideo from '@/assets/teacher/editor-video.svg'
import {
  nextPosition,
  useCreateModuleMutation,
  useCreateTestMutation,
  useUpdateModuleMutation,
} from '@/features/teacher/lessonEditorApi'
import type { LessonOut, ModuleOut, ModulePart, TestOut } from '@/features/teacher/lessonEditorApi'
import { generateId } from '@/shared/lib/uuid'
import Spinner from '@/shared/ui/Spinner'
import { editor, workspace } from './content'
import { moduleNumber, partModules } from './lessonStructure'
import type { Selection } from './lessonStructure'
import { dashedButton, eyebrow, panel } from './styles'
import { useAction } from './useAction'

const t = workspace.structure

function ModuleItem({
  lesson,
  module,
  index,
  siblings,
  selected,
  readOnly,
  onSelect,
}: {
  lesson: LessonOut
  module: ModuleOut
  index: number
  siblings: ModuleOut[]
  selected: boolean
  readOnly: boolean
  onSelect: (selection: Selection) => void
}) {
  const [update] = useUpdateModuleMutation()
  const move = useAction()
  const cards = [...module.cards].sort((a, b) => a.position - b.position)

  // Позиції в межах частини унікальні: міняємо місцями через вільну тимчасову позицію.
  const swap = (direction: -1 | 1) => {
    const other = siblings[index + direction]
    if (!other) return
    const temp = nextPosition(siblings)
    void move.run(async () => {
      await update({ lessonId: lesson.id, id: module.id, patch: { position: temp } }).unwrap()
      await update({ lessonId: lesson.id, id: other.id, patch: { position: module.position } }).unwrap()
      await update({ lessonId: lesson.id, id: module.id, patch: { position: other.position } }).unwrap()
    })
  }

  return (
    <li
      className={`flex flex-col gap-2.5 rounded-[14px] border p-3 ${selected ? 'border-accent bg-surface-2' : 'border-line bg-surface'}`}
    >
      <div className="flex items-center gap-2.5">
        {!readOnly && (
          <div className="flex shrink-0 flex-col">
            <button
              type="button"
              aria-label={`${t.up}: ${module.title}`}
              disabled={index === 0 || move.busy}
              onClick={() => swap(-1)}
              className="h-5 w-6 rounded text-xs leading-none text-dim hover:text-parchment focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-30"
            >
              ▲
            </button>
            <button
              type="button"
              aria-label={`${t.down}: ${module.title}`}
              disabled={index === siblings.length - 1 || move.busy}
              onClick={() => swap(1)}
              className="h-5 w-6 rounded text-xs leading-none text-dim hover:text-parchment focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-30"
            >
              ▼
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => onSelect({ kind: 'module', id: module.id })}
          className="flex min-w-0 flex-1 flex-col text-left focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
        >
          <span className="text-sm leading-5 font-semibold text-parchment">
            {t.module(moduleNumber(lesson, module.id), module.title)}
          </span>
          <span className="text-[11px] leading-[16.5px] text-dim">
            {t.moduleMeta(module.duration_min, cards.length)}
          </span>
        </button>
        {move.busy ? (
          <Spinner className="text-accent" />
        ) : (
          <button
            type="button"
            aria-label={`${t.edit}: ${module.title}`}
            onClick={() => onSelect({ kind: 'module', id: module.id })}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            <img src={iconPencil} alt="" width={16} height={16} />
          </button>
        )}
      </div>
      {(cards.length > 0 || !readOnly) && (
        <div className="flex flex-wrap items-center gap-1.5 pl-[34px]">
          {cards.map((card) => (
            <span
              key={card.id}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-oil px-2.5 text-xs leading-4 text-muted"
            >
              <img src={card.kind === 'video' ? iconVideo : iconCard} alt="" width={14} height={14} />
              {t.kinds[card.kind] ?? card.kind}
            </span>
          ))}
          {!readOnly && (
            <button
              type="button"
              onClick={() => onSelect({ kind: 'module', id: module.id, addCard: true })}
              className="h-8 rounded px-2 text-xs leading-4 font-semibold text-accent hover:text-parchment focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              {t.addCard}
            </button>
          )}
        </div>
      )}
      {move.error && (
        <p role="alert" className="text-xs text-accent">
          {move.error}
        </p>
      )}
    </li>
  )
}

function PartList({
  lesson,
  part,
  selection,
  readOnly,
  onSelect,
}: {
  lesson: LessonOut
  part: ModulePart
  selection: Selection
  readOnly: boolean
  onSelect: (selection: Selection) => void
}) {
  const modules = partModules(lesson, part)
  const [create] = useCreateModuleMutation()
  const add = useAction()

  const addModule = () => {
    const id = generateId()
    void add
      .run(() =>
        create({
          lessonId: lesson.id,
          id,
          part,
          position: nextPosition(modules),
          title: t.newModuleTitle,
          duration_min: 3,
        }).unwrap(),
      )
      .then((ok) => ok && onSelect({ kind: 'module', id }))
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className={eyebrow}>{part === 'shelter' ? t.shelter : t.main}</h3>
        <span className="text-right text-[11px] leading-[16.5px] text-dim">
          {part === 'shelter' ? t.shelterNote : t.mainNote}
        </span>
      </div>
      {modules.length === 0 && <p className="text-sm text-dim">{editor.modules.empty}</p>}
      <ol className="flex flex-col gap-2">
        {modules.map((module, index) => (
          <ModuleItem
            key={module.id}
            lesson={lesson}
            module={module}
            index={index}
            siblings={modules}
            selected={selection?.kind === 'module' && selection.id === module.id}
            readOnly={readOnly}
            onSelect={onSelect}
          />
        ))}
      </ol>
      {!readOnly && (
        <button type="button" onClick={addModule} disabled={add.busy} className={dashedButton}>
          {add.busy ? <Spinner /> : <img src={iconPlus} alt="" width={16} height={16} />}
          {t.addModule}
        </button>
      )}
      {add.error && (
        <p role="alert" className="text-xs text-accent">
          {add.error}
        </p>
      )}
    </div>
  )
}

function testMeta(test: TestOut): string {
  return test.window_enabled && test.window_hours ? editor.tests.windowHours(test.window_hours) : editor.tests.noWindow
}

/** Ліва колонка: модулі укриттєвої й основної частини з картками, тести уроку. */
export default function Structure({
  lesson,
  selection,
  readOnly,
  onSelect,
}: {
  lesson: LessonOut
  selection: Selection
  readOnly: boolean
  onSelect: (selection: Selection) => void
}) {
  const [createTest] = useCreateTestMutation()
  const add = useAction()

  const addTest = () => {
    const id = generateId()
    void add
      .run(() =>
        createTest({
          lessonId: lesson.id,
          id,
          title: t.newTestTitle,
          window_enabled: false,
          window_hours: null,
        }).unwrap(),
      )
      .then((ok) => ok && onSelect({ kind: 'test', id, question: 'new' }))
  }

  return (
    <section aria-labelledby="structure-title" className={`${panel} gap-4`}>
      <div className="flex flex-col gap-1">
        <h2 id="structure-title" className="font-heading text-xl leading-7 tracking-[-0.2px] text-parchment">
          {t.title}
        </h2>
        <p className="text-xs leading-4 text-dim">{t.hint}</p>
      </div>
      <PartList lesson={lesson} part="shelter" selection={selection} readOnly={readOnly} onSelect={onSelect} />
      <PartList lesson={lesson} part="main" selection={selection} readOnly={readOnly} onSelect={onSelect} />
      <div className="flex flex-col gap-2">
        <h3 className={eyebrow}>{t.tests}</h3>
        {lesson.tests.length === 0 && <p className="text-sm text-dim">{editor.tests.empty}</p>}
        <ul className="flex flex-col gap-2">
          {lesson.tests.map((test) => {
            const selected = selection?.kind === 'test' && selection.id === test.id
            return (
              <li key={test.id}>
                <button
                  type="button"
                  onClick={() => onSelect({ kind: 'test', id: test.id, question: null })}
                  className={`flex w-full items-center gap-2.5 rounded-[14px] border p-3 text-left focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                    selected ? 'border-accent bg-surface-2' : 'border-line bg-surface hover:bg-surface-2'
                  }`}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft">
                    <img src={iconTest} alt="" width={18} height={18} />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm leading-5 font-semibold text-parchment">
                      {test.title} · {t.questions(test.questions.length)}
                    </span>
                    <span className="text-[11px] leading-[16.5px] text-dim">{testMeta(test)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {!readOnly && (
          <button type="button" onClick={addTest} disabled={add.busy} className={dashedButton}>
            {add.busy ? <Spinner /> : <img src={iconPlus} alt="" width={16} height={16} />}
            {t.addTest}
          </button>
        )}
        {add.error && (
          <p role="alert" className="text-xs text-accent">
            {add.error}
          </p>
        )}
      </div>
    </section>
  )
}
