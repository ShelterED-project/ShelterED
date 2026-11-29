import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  message: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

/** Підтвердження дії в стилі застосунку замість window.confirm. Esc скасовує, фокус на «Підтвердити». */
export default function ConfirmDialog({ message, confirmLabel = 'Підтвердити', cancelLabel = 'Скасувати', onConfirm, onCancel }: Props) {
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    confirmRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [onCancel])

  // Портал у body: вікно поверх усього, навіть якщо його викликали з картки з transform чи overflow.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={message}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-sm flex-col gap-5 rounded-[22px] border border-line bg-surface p-5 shadow-lg"
      >
        <p className="text-[15px] leading-6 text-parchment">{message}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 rounded-[10px] border border-line-strong px-4 text-sm font-semibold text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            className="h-11 rounded-[10px] bg-accent px-4 text-sm font-bold text-oil focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
