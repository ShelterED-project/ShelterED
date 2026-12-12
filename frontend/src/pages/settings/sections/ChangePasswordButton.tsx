import { useEffect, useRef, useState } from 'react'
import { changePassword as t } from '../content'
import ChangePasswordCard from './ChangePasswordCard'
import { outlineButton } from './styles'

/** Кнопка в профілі: зміна пароля відкривається модалкою, а не займає місце в налаштуваннях. */
export default function ChangePasswordButton() {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={outlineButton}>
        {t.open}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === ref.current && setOpen(false)}
        aria-label={t.open}
        className="m-auto w-[calc(100%-2.5rem)] max-w-[480px] rounded-[22px] bg-transparent p-0 text-parchment backdrop:bg-oil/80"
      >
        {/* Форма монтується лише відкритою: після закриття поля й повідомлення скидаються. */}
        {open && (
          <div className="relative">
            <ChangePasswordCard />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t.close}
              className="absolute top-4 right-4 flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none md:top-5 md:right-5"
            >
              ✕
            </button>
          </div>
        )}
      </dialog>
    </>
  )
}
