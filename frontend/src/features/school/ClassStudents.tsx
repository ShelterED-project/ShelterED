import { useState } from 'react'
import { getErrorMessage } from '@/features/auth/errors'
import { dateTimeLabel } from '@/shared/lib/date'
import { deletion } from '@/features/privacy/content'
import { useRequestDeletionMutation } from '@/features/privacy/privacyApi'
import { useConfirm } from '@/shared/ui/useConfirm'
import Guardians from './Guardians'
import {
  useClassStudentsQuery,
  useCreateParentLinkCodeMutation,
  useResetStudentPinMutation,
  useSetStudentActiveMutation,
} from './schoolApi'
import type { ClassStudent } from './schoolApi'

const t = {
  loading: 'Завантажуємо учнів…',
  offline: 'Немає звʼязку: список учнів недоступний.',
  empty: 'У класі ще немає учнів. Вони приєднуються самі за кодом класу.',
  parentCode: 'Код для батьків',
  guardians: 'Дорослі',
  deactivate: 'Вимкнути доступ',
  activate: 'Увімкнути доступ',
  inactive: 'доступ вимкнено',
  confirmDeactivate: (name: string) =>
    `Вимкнути доступ для ${name}? Учень не зможе увійти й не потрапить у перекличку. Увімкнути можна будь-коли.`,
  guardiansTitle: 'Мають доступ до дитини',
  resetPin: 'Скинути PIN',
  confirmReset: (name: string) => `Скинути PIN для ${name}? Учень задасть новий при наступному вході.`,
  pinReset: 'PIN скинуто: учень задасть новий під час входу.',
  code: (code: string, until: string) => `Код ${code}, діє до ${until}. Передайте його батькам: вони введуть код у своєму кабінеті.`,
}

const action =
  'h-9 rounded-lg border border-line-strong px-3 text-xs font-semibold whitespace-nowrap text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'

function name(student: ClassStudent): string {
  return [student.display_name, student.last_name].filter(Boolean).join(' ')
}

function StudentRow({ classId, student }: { classId: string; student: ClassStudent }) {
  const [createCode, codeState] = useCreateParentLinkCodeMutation()
  const [resetPin, pinState] = useResetStudentPinMutation()
  const [requestDeletion, deletionState] = useRequestDeletionMutation()
  const [setActive, activeState] = useSetStudentActiveMutation()
  const [note, setNote] = useState<string>()
  const [showGuardians, setShowGuardians] = useState(false)
  const [confirm, dialog] = useConfirm()

  async function onCode() {
    setNote(undefined)
    try {
      const result = await createCode(student.student_id).unwrap()
      setNote(t.code(result.code, dateTimeLabel(result.expires_at)))
    } catch {
      // Текст помилки нижче.
    }
  }

  async function onReset() {
    if (!(await confirm(t.confirmReset(name(student))))) return
    setNote(undefined)
    try {
      await resetPin({ classId, studentId: student.student_id }).unwrap()
      setNote(t.pinReset)
    } catch {
      // Текст помилки нижче.
    }
  }

  async function onDelete() {
    if (!(await confirm(deletion.adminRequestConfirm(name(student))))) return
    setNote(undefined)
    try {
      await requestDeletion({ studentId: student.student_id, reason: 'duplicate_account' }).unwrap()
      setNote(deletion.adminRequested)
    } catch {
      // Текст помилки нижче.
    }
  }

  async function onToggleActive() {
    if (student.is_active && !(await confirm(t.confirmDeactivate(name(student))))) return
    setNote(undefined)
    try {
      await setActive({ classId, studentId: student.student_id, isActive: !student.is_active }).unwrap()
    } catch {
      // Текст помилки нижче.
    }
  }

  const error = codeState.error ?? pinState.error ?? deletionState.error ?? activeState.error
  return (
    <li className="flex flex-col gap-2 border-t border-line-soft py-3 first:border-t-0">
      {dialog}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`min-w-0 text-[15px] font-medium ${student.is_active ? 'text-parchment' : 'text-dim'}`}>
          {name(student)}
          {!student.is_active && <span className="ml-2 text-xs font-semibold text-danger">{t.inactive}</span>}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-expanded={showGuardians}
            onClick={() => setShowGuardians((v) => !v)}
            className={action}
          >
            {t.guardians}
          </button>
          <button type="button" onClick={onCode} disabled={codeState.isLoading} className={action}>
            {t.parentCode}
          </button>
          <button type="button" onClick={onReset} disabled={pinState.isLoading} className={action}>
            {t.resetPin}
          </button>
          <button type="button" onClick={onToggleActive} disabled={activeState.isLoading} className={action}>
            {student.is_active ? t.deactivate : t.activate}
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={deletionState.isLoading}
            className={`${action} text-danger`}
          >
            {deletion.adminRequest}
          </button>
        </div>
      </div>
      {showGuardians && (
        <div className="rounded-lg bg-surface-2 px-3 py-2">
          <p className="text-xs font-semibold text-muted">{t.guardiansTitle}</p>
          <Guardians studentId={student.student_id} canUnlink />
        </div>
      )}
      {note && (
        <p role="status" className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-parchment select-all">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {getErrorMessage(error)}
        </p>
      )}
    </li>
  )
}

/** Учні класу з діями «Дорослі», «Код для батьків» і «Скинути PIN» (вчитель класу й адмін школи). */
export default function ClassStudents({ classId }: { classId: string }) {
  const { data, isLoading, isError } = useClassStudentsQuery(classId, { refetchOnMountOrArgChange: true })
  if (isLoading)
    return (
      <p role="status" className="text-sm text-muted">
        {t.loading}
      </p>
    )
  if (isError && !data) return <p className="text-sm text-muted">{t.offline}</p>
  if (!data || data.length === 0) return <p className="text-sm text-muted">{t.empty}</p>
  return (
    <ul className="flex flex-col">
      {data.map((student) => (
        <StudentRow key={student.student_id} classId={classId} student={student} />
      ))}
    </ul>
  )
}
