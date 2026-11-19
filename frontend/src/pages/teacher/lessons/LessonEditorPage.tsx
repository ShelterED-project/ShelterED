import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { skipToken } from '@reduxjs/toolkit/query/react'
import iconPublish from '@/assets/teacher/editor-publish.svg'
import {
  useDeleteLessonMutation,
  useLessonQuery,
  usePublishLessonMutation,
  useUnpublishLessonMutation,
} from '@/features/teacher/lessonEditorApi'
import type { LessonOut } from '@/features/teacher/lessonEditorApi'
import { timeLabel } from '@/shared/lib/date'
import Spinner from '@/shared/ui/Spinner'
import TeacherHeader from '../sections/TeacherHeader'
import TeacherSidebar from '../sections/TeacherSidebar'
import TeacherTabs from '../sections/TeacherTabs'
import AssignSection from './AssignSection'
import { editor, lessonStatus, workspace } from './content'
import LessonDetails from './LessonDetails'
import ModuleEditor from './ModuleEditor'
import Readiness from './Readiness'
import { partModules } from './lessonStructure'
import type { Selection } from './lessonStructure'
import Structure from './Structure'
import { dangerButton, panel, primaryButton, secondaryButton } from './styles'
import TestEditor from './TestEditor'
import { useAction } from './useAction'

/** Що відкрити спершу: перший модуль укриття, інакше будь-який модуль, інакше тест. */
function defaultSelection(lesson: LessonOut): Selection {
  const module = partModules(lesson, 'shelter')[0] ?? partModules(lesson, 'main')[0]
  if (module) return { kind: 'module', id: module.id }
  const test = lesson.tests[0]
  return test ? { kind: 'test', id: test.id, question: null } : null
}

/** Вибране ще є в уроці (могли видалити в іншій вкладці чи щойно тут) — інакше типове. */
function validSelection(lesson: LessonOut, selection: Selection | undefined): Selection {
  if (selection?.kind === 'module' && lesson.modules.some((m) => m.id === selection.id)) return selection
  if (selection?.kind === 'test' && lesson.tests.some((x) => x.id === selection.id)) return selection
  return defaultSelection(lesson)
}

function Workspace({ lesson, readOnly }: { lesson: LessonOut; readOnly: boolean }) {
  // undefined — ще нічого не вибирали: відкриваємо типове.
  const [picked, setPicked] = useState<Selection | undefined>(undefined)
  const selection = validSelection(lesson, picked)

  const select = (next: Selection) => {
    setPicked(next)
    // Одна колонка (планшет, телефон): редактор нижче структури, показуємо його.
    if (window.matchMedia('(max-width: 1279px)').matches) {
      requestAnimationFrame(() =>
        document.getElementById('editor-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      )
    }
  }

  const module = selection?.kind === 'module' ? lesson.modules.find((m) => m.id === selection.id) : undefined
  const test = selection?.kind === 'test' ? lesson.tests.find((x) => x.id === selection.id) : undefined

  return (
    <div className="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)] xl:items-start 2xl:grid-cols-[340px_minmax(0,1fr)_320px] 2xl:gap-6">
      {/* Дві колонки (xl): ліва на два ряди, тож «Готовність» іде одразу під редактором, а не під структурою. */}
      <div className="flex flex-col gap-5 xl:row-span-2">
        <LessonDetails key={lesson.id} lesson={lesson} readOnly={readOnly} />
        <Structure lesson={lesson} selection={selection} readOnly={readOnly} onSelect={select} />
      </div>

      <div id="editor-panel" className="flex min-w-0 scroll-mt-24 flex-col gap-5">
        {module ? (
          <ModuleEditor
            // Новий модуль — новий стан форми; addCard — щоб поле нової картки отримало фокус.
            key={`${module.id}-${selection?.kind === 'module' && selection.addCard ? 'add' : 'edit'}`}
            lesson={lesson}
            module={module}
            addCard={selection?.kind === 'module' && Boolean(selection.addCard)}
            readOnly={readOnly}
            onDeleted={() => setPicked(null)}
          />
        ) : test && selection?.kind === 'test' ? (
          <TestEditor
            key={test.id}
            lesson={lesson}
            test={test}
            questionId={selection.question}
            readOnly={readOnly}
            onSelectQuestion={(question) => setPicked({ kind: 'test', id: test.id, question })}
            onDeleted={() => setPicked(null)}
          />
        ) : (
          <p className={`${panel} text-sm text-muted`}>{workspace.empty}</p>
        )}
      </div>

      <div className="flex flex-col gap-5 xl:col-start-2 xl:row-start-2 2xl:col-start-3 2xl:row-span-2 2xl:row-start-1">
        <Readiness lesson={lesson} />
        <AssignSection lesson={lesson} />
      </div>
    </div>
  )
}

/**
 * Редактор уроку в три колонки: структура, вибраний модуль чи питання, готовність до Рюкзака.
 * Кожна зміна одразу йде на сервер (авторинг — онлайн), id створює клієнт.
 * Опублікований урок лише для перегляду: сервер не дає його змінювати.
 */
export default function LessonEditorPage() {
  const { lessonId } = useParams()
  const lesson = useLessonQuery(lessonId ?? skipToken)
  const [remove] = useDeleteLessonMutation()
  const [publish] = usePublishLessonMutation()
  const [unpublish] = useUnpublishLessonMutation()
  const del = useAction()
  const status = useAction()
  const navigate = useNavigate()
  // currentData — лише урок з цієї адреси: при переході до іншого уроку не показуємо попередній.
  const data = lesson.currentData
  const readOnly = data?.status === 'published'

  const deleteLesson = async () => {
    if (!data || !window.confirm(editor.confirmDelete)) return
    if (await del.run(() => remove(data.id).unwrap())) navigate('/teacher/lessons')
  }

  return (
    <div className="flex min-h-screen">
      <TeacherSidebar activeId="lessons" />
      <div className="flex min-w-0 flex-1 flex-col">
        <TeacherHeader />
        <main className="flex flex-col gap-5 px-5 pt-6 pb-24 md:px-8 md:pb-8 xl:gap-6 xl:px-10 xl:py-8">
          <Link
            to="/teacher/lessons"
            className="self-start rounded text-sm font-semibold text-muted hover:text-parchment focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            {editor.back}
          </Link>

          {!data ? (
            lesson.isFetching ? (
              <div
                role="status"
                aria-live="polite"
                className={`${panel} flex-row items-center gap-3 text-[15px] text-muted`}
              >
                <Spinner large className="text-accent" />
                {editor.loading}
              </div>
            ) : (
              <p role="alert" className="text-sm text-muted">
                {editor.notFound}
              </p>
            )
          ) : (
            <>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 flex-col">
                  <h1 className="font-heading text-2xl leading-[30px] tracking-[-0.24px] text-parchment xl:text-[28px] xl:leading-[35px]">
                    {data.title}
                  </h1>
                  <p className="text-sm leading-5 text-dim">
                    {workspace.status(lessonStatus[data.status], timeLabel(data.updated_at))}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1.5 text-xs leading-4 font-bold ${
                      readOnly ? 'bg-safe/15 text-safe' : 'bg-line-soft text-muted'
                    }`}
                  >
                    {workspace.versionPill(lessonStatus[data.status], data.version)}
                  </span>
                  {readOnly ? (
                    <button
                      type="button"
                      disabled={status.busy}
                      onClick={() => void status.run(() => unpublish(data.id).unwrap())}
                      className={secondaryButton}
                    >
                      {status.busy && <Spinner />}
                      {status.busy ? editor.unpublishing : editor.unpublish}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={del.busy || status.busy}
                        onClick={() => void deleteLesson()}
                        className={dangerButton}
                      >
                        {del.busy && <Spinner />}
                        {editor.deleteLesson}
                      </button>
                      <button
                        type="button"
                        disabled={status.busy || del.busy}
                        onClick={() => void status.run(() => publish(data.id).unwrap())}
                        className={primaryButton}
                      >
                        {status.busy ? <Spinner /> : <img src={iconPublish} alt="" width={16} height={16} />}
                        {status.busy ? editor.publishing : editor.publish}
                      </button>
                    </>
                  )}
                </div>
              </div>
              {(status.error ?? del.error) && (
                <p role="alert" className="text-sm font-semibold text-accent">
                  {status.error ?? del.error}
                </p>
              )}
              {readOnly && (
                <p role="status" className="rounded-2xl border border-line bg-surface-2 p-4 text-sm text-muted">
                  {editor.readOnly}
                </p>
              )}

              <Workspace lesson={data} readOnly={readOnly} />
            </>
          )}
        </main>
      </div>
      <TeacherTabs activeId="lessons" />
    </div>
  )
}
