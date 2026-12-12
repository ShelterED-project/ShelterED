import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { useChangePasswordMutation } from '@/features/auth/authApi'
import { getErrorMessage } from '@/features/auth/errors'
import { saveSession, sessionFromTokens } from '@/features/auth/session'
import { PasswordField } from '@/shared/ui/Field'
import { changePassword as t } from '../content'
import { outlineButton } from './styles'

const primaryButton =
  'flex h-12 items-center justify-center rounded-[10px] bg-accent px-5 text-[15px] font-bold text-oil focus-visible:ring-2 focus-visible:ring-parchment focus-visible:outline-none disabled:opacity-60'

/** Зміна власного пароля дорослим у модалці. Інші пристрої виходять, цей отримує нові токени. */
export default function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const dispatch = useAppDispatch()
  const session = useAppSelector((s) => s.auth.session)
  const persisted = useAppSelector((s) => s.auth.persisted)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({})
  const [done, setDone] = useState(false)
  const [change, { isLoading, error }] = useChangePasswordMutation()

  async function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    const found: typeof errors = {}
    if (!current) found.current = t.currentRequired
    if (next.length < 8 || next.length > 128) found.next = t.length
    else if (next === current) found.next = t.same
    setErrors(found)
    if (Object.keys(found).length > 0) return
    try {
      const tokens = await change({ current_password: current, new_password: next }).unwrap()
      if (session) await saveSession(dispatch, sessionFromTokens(tokens, session.user), persisted)
      setDone(true)
    } catch {
      // Текст помилки сервера нижче.
    }
  }

  const header = (title: string, text: string) => (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 id="change-password-title" className="font-heading text-xl leading-7 text-parchment md:text-[22px]">
          {title}
        </h2>
        <p className="mt-1 text-sm leading-5 text-dim">{text}</p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t.close}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
      >
        ✕
      </button>
    </div>
  )

  if (done) {
    return (
      <div className="flex flex-col gap-5 p-5 md:p-6">
        {header(t.doneTitle, t.doneText)}
        <button type="button" onClick={onClose} autoFocus className={primaryButton}>
          {t.doneButton}
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 p-5 md:p-6">
      {header(t.title, t.text)}
      <PasswordField
        label={t.current}
        autoComplete="current-password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        error={errors.current}
      />
      <PasswordField
        label={t.next}
        autoComplete="new-password"
        hint={t.hint}
        value={next}
        onChange={(e) => setNext(e.target.value)}
        error={errors.next}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {getErrorMessage(error)}
        </p>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className={outlineButton}>
          {t.cancel}
        </button>
        <button type="submit" disabled={isLoading} className={primaryButton}>
          {isLoading ? t.saving : t.submit}
        </button>
      </div>
    </form>
  )
}
