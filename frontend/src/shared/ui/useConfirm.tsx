import { useCallback, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import ConfirmDialog from './ConfirmDialog'

/** const [confirm, dialog] = useConfirm(); if (!(await confirm('Текст?'))) return; ... {dialog} у розмітці. */
export function useConfirm(): [(message: string) => Promise<boolean>, ReactNode] {
  const [message, setMessage] = useState<string | null>(null)
  const resolver = useRef<((ok: boolean) => void) | null>(null)

  const confirm = useCallback(
    (text: string) =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false)
        resolver.current = resolve
        setMessage(text)
      }),
    [],
  )

  const close = useCallback((ok: boolean) => {
    resolver.current?.(ok)
    resolver.current = null
    setMessage(null)
  }, [])
  const onConfirm = useCallback(() => close(true), [close])
  const onCancel = useCallback(() => close(false), [close])

  const dialog = message !== null ? <ConfirmDialog message={message} onConfirm={onConfirm} onCancel={onCancel} /> : null
  return [confirm, dialog]
}
