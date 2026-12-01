import { Link } from 'react-router'
import LogoutButton from '@/features/auth/LogoutButton'
import Brand from './Brand'
import NavIcon from './NavIcon'

/** to: маршрут розділу; без нього пункт поки без переходу (розділ ще не зроблено).
 * badge: лічильник нового (наприклад, непрочитаних розмов); 0 — без значка. */
export type NavItem = { id: string; label: string; icon: string; to?: string; badge?: number }
export type SidebarUser = { initials: string; name: string; role: string }

type Props = {
  items: NavItem[]
  activeId: string
  user: SidebarUser
  /** Сторінка показує користувача в шапці на планшеті: у вузькому меню ініціали не дублюємо */
  userInHeader?: boolean
}

export default function AppSidebar({ items, activeId, user, userInHeader = false }: Props) {
  return (
    <aside className="sticky top-0 hidden h-screen w-[84px] shrink-0 flex-col gap-6 border-r border-line-soft bg-sidebar px-3 py-6 md:flex xl:w-[260px] xl:px-4">
      <div className="flex justify-center px-2 xl:justify-start">
        <Brand size="app" collapsible />
      </div>

      <nav aria-label="Розділи" className="flex flex-col gap-1">
        {items.map((item) => {
          const isActive = item.id === activeId
          const className = `flex h-11 items-center justify-center gap-3 rounded-[10px] px-3 text-[15px] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none xl:justify-start ${
            isActive ? 'bg-surface-2 font-semibold text-accent' : 'text-muted hover:bg-surface'
          }`
          const badge = item.badge && item.badge > 0 ? (item.badge > 9 ? '9+' : String(item.badge)) : null
          const content = (
            <>
              <span className="relative flex">
                <NavIcon src={item.icon} size={20} />
                {badge && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-2 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-none font-bold text-oil xl:hidden"
                  >
                    {badge}
                  </span>
                )}
              </span>
              <span className="sr-only xl:not-sr-only">{item.label}</span>
              {badge && (
                <>
                  <span className="sr-only">: {item.badge}</span>
                  <span
                    aria-hidden="true"
                    className="ml-auto hidden h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] leading-none font-bold text-oil xl:flex"
                  >
                    {badge}
                  </span>
                </>
              )}
            </>
          )
          return item.to ? (
            <Link key={item.id} to={item.to} aria-current={isActive ? 'page' : undefined} className={className}>
              {content}
            </Link>
          ) : (
            <button
              key={item.id}
              type="button"
              disabled
              title="Незабаром"
              className={`${className} cursor-not-allowed opacity-50 hover:bg-transparent`}
            >
              {content}
              <span className="hidden rounded-md bg-line-soft px-1.5 py-0.5 text-[11px] text-dim xl:inline">Незабаром</span>
            </button>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-3">
        <div className={`items-center justify-center gap-3 px-2 xl:flex xl:justify-start ${userInHeader ? 'hidden' : 'flex'}`}>
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-sm font-bold text-parchment">
            {user.initials}
          </div>
          <div className="hidden min-w-0 xl:block">
            <p className="text-sm font-semibold text-parchment">{user.name}</p>
            <p className="text-xs text-dim">{user.role}</p>
          </div>
        </div>
        <LogoutButton className="h-11 rounded-[10px] px-3 hover:bg-surface xl:justify-start" />
      </div>
    </aside>
  )
}
