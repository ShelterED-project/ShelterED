import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { useChangePasswordMutation } from '@/features/auth/authApi'
import { getErrorMessage } from '@/features/auth/errors'
import { saveSession, sessionFromTokens } from '@/features/auth/session'
import { PasswordField } from '@/shared/ui/Field'
import { changePassword as t } from '../content'
import { card, heading, outlineButton } from './styles'

/** Зміна власного пароля дорослим. Інші пристрої виходять, цей отримує нові токени. */
export default function ChangePasswordCard() {
  const dispatch = useAppDispatch()
  const session = useAppSelector((s) => s.auth.session)
  const persisted = useAppSelector((s) => s.auth.persisted)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [done, setDone] = useState(false)
  const [change, { isLoading, error }] = useChangePasswordMutation()

  async function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    setDone(false)
    if (!current) return setFieldError(t.currentRequired)
    if (next.length < 8 || next.length > 128) return setFieldError(t.length)
    if (next === current) return setFieldError(t.same)
    setFieldError(undefined)
    try {
      const tokens = await change({ current_password: current, new_password: next }).unwrap()
      if (session) await saveSession(dispatch, sessionFromTokens(tokens, session.user), persisted)
      setCurrent('')
      setNext('')
      setDone(true)
    } catch {
      // Текст помилки нижче.
    }
  }

  const message = fieldError ?? (error ? getErrorMessage(error) : undefined)
  return (
    <section className={card}>
      <h2 className={heading}>{t.title}</h2>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <PasswordField
          label={t.current}
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <PasswordField
          label={t.next}
          autoComplete="new-password"
          hint={t.hint}
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        {message && (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        )}
        {done && (
          <p role="status" className="text-sm text-safe">
            {t.done}
          </p>
        )}
        <button type="submit" disabled={isLoading} className={outlineButton}>
          {isLoading ? t.saving : t.submit}
        </button>
      </form>
    </section>
  )
}
