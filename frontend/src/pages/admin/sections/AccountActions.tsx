import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { useSetUserActiveMutation, useSetUserPasswordMutation } from '@/features/admin/adminApi'
import { getErrorMessage } from '@/features/auth/errors'
import { useConfirm } from '@/shared/ui/useConfirm'
import { accounts as t } from '../content'

const button =
  'h-9 rounded-lg border border-line-strong px-3 text-xs font-semibold whitespace-nowrap text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'

type Props = {
  userId: string
  name: string
  isActive: boolean
  /** Дорослі: адміністрація задає новий пароль; учні входять за PIN */
  adult: boolean
}

/** Доступ користувача школи: вимкнути/увімкнути й новий пароль дорослому. */
export default function AccountActions({ userId, name, isActive, adult }: Props) {
  const [setActive, activeState] = useSetUserActiveMutation()
  const [setPassword, passwordState] = useSetUserPasswordMutation()
  const [editing, setEditing] = useState(false)
  const [password, setPasswordValue] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [note, setNote] = useState<string>()
  const [confirm, dialog] = useConfirm()

  async function toggle() {
    if (isActive && !(await confirm(t.confirmDeactivate(name)))) return
    setNote(undefined)
    try {
      await setActive({ userId, isActive: !isActive }).unwrap()
    } catch {
      // Текст помилки нижче.
    }
  }

  async function savePassword(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (password.length < 8 || password.length > 128) return setFieldError(t.passwordLength)
    setFieldError(undefined)
    try {
      await setPassword({ userId, password }).unwrap()
      setEditing(false)
      setPasswordValue('')
      setNote(t.passwordSet(name))
    } catch {
      // Текст помилки нижче.
    }
  }

  const error = fieldError ?? getErrorMessage(activeState.error ?? passwordState.error)
  return (
    <div className="flex w-full flex-col gap-2 pl-12">
      {dialog}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={activeState.isLoading} onClick={() => void toggle()} className={button}>
          {isActive ? t.deactivate : t.activate}
        </button>
        {adult && (
          <button
            type="button"
            aria-expanded={editing}
            onClick={() => {
              setEditing((v) => !v)
              setNote(undefined)
            }}
            className={button}
          >
            {t.newPassword}
          </button>
        )}
      </div>
      {editing && (
        <form onSubmit={savePassword} noValidate className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label={t.newPassword}
            autoComplete="off"
            placeholder={t.passwordPlaceholder}
            value={password}
            onChange={(e) => setPasswordValue(e.target.value)}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-oil px-3 text-sm text-parchment outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          <button type="submit" disabled={passwordState.isLoading} className={`${button} border-accent text-accent`}>
            {t.save}
          </button>
        </form>
      )}
      {note && (
        <p role="status" className="text-xs text-safe">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
