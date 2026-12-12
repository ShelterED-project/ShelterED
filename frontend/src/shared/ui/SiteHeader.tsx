import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { homeByRole } from '@/features/auth/session'
import { useCurrentUser } from '@/features/auth/useCurrentUser'
import Brand from './Brand'
import Button from './Button'

export type NavLink = { href: string; label: string }

/** Два входи: учні — за кодом класу, дорослі — з поштою. На телефоні — з поясненням, кому який. */
const entries = [
  { to: '/register', title: 'Увійти як учень', text: 'За кодом класу від вчителя', primary: true },
  { to: '/login', title: 'Увійти як вчитель, батьки чи школа', text: 'З електронною поштою й паролем', primary: false },
]

/** Телефон: одна кнопка «Увійти», під нею дві картки входу. */
function MobileSignIn() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  return (
    <div ref={box} className="md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-sign-in"
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 items-center gap-2 rounded-[10px] bg-accent px-4 text-[15px] font-bold text-oil focus-visible:ring-2 focus-visible:ring-parchment focus-visible:outline-none"
      >
        Увійти
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className={open ? 'rotate-180' : ''}>
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          id="mobile-sign-in"
          className="absolute inset-x-0 top-full flex flex-col gap-3 border-b border-line-soft bg-oil px-4 pt-3 pb-4"
        >
          <p className="text-sm text-muted">Хто ви? Оберіть свій вхід:</p>
          {entries.map((e) => (
            <Link
              key={e.to}
              to={e.to}
              onClick={() => setOpen(false)}
              className={`flex min-h-16 flex-col justify-center rounded-[14px] border px-4 py-3 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                e.primary ? 'border-accent bg-accent text-oil' : 'border-line-strong bg-surface text-parchment'
              }`}
            >
              <span className="text-[17px] leading-6 font-bold">{e.title} →</span>
              <span className={`text-sm leading-5 ${e.primary ? 'text-oil/80' : 'text-muted'}`}>{e.text}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export default function SiteHeader({ links }: { links: NavLink[] }) {
  // Із сесією замість входів — перехід у кабінет: інакше здається, що вхід злетів.
  const user = useCurrentUser()
  return (
    <header className="sticky top-0 z-10 border-b border-line-soft bg-oil/95 backdrop-blur-sm">
      <div className="relative mx-auto flex h-16 max-w-[1296px] items-center justify-between gap-3 px-4 md:h-20 md:px-8 xl:px-[72px]">
        <Brand size="header" />
        <nav aria-label="Головна навігація" className="hidden items-center gap-8 xl:flex">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="text-[15px] text-muted hover:text-parchment">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2 md:gap-3">
          {user ? (
            <Button to={homeByRole[user.role]} variant="primary" className="h-11 px-3 text-[15px] md:px-5">
              До кабінету
            </Button>
          ) : (
            <>
              <MobileSignIn />
              <div className="hidden items-center gap-3 md:flex">
                <Button to="/login" variant="outline" className="h-11 px-5 text-[15px]">
                  Увійти як вчитель / батьки
                </Button>
                <Button to="/register" variant="primary" className="h-11 px-5 text-[15px]">
                  Увійти як учень
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
