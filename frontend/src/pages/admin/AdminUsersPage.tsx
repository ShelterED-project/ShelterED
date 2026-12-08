import { useState } from 'react'
import iconSearch from '@/assets/admin/search.svg'
import { useManagedUsersQuery, useSchoolParentsQuery } from '@/features/admin/adminApi'
import type { ListedRole, SchoolParent, SchoolUser } from '@/features/admin/adminApi'
import { userInitials, userName } from '@/features/admin/format'
import { useCurrentUser } from '@/features/auth/useCurrentUser'
import AdminDeletionQueue from '@/features/privacy/AdminDeletionQueue'
import { useClassesQuery } from '@/features/teacher/teacherApi'
import { shortDateLabel } from '@/shared/lib/date'
import { accounts, loading, offline, roleLabels, usersPage as t } from './content'
import AccountActions from './sections/AccountActions'
import AdminHeader from './sections/AdminHeader'
import AdminSidebar from './sections/AdminSidebar'
import AdminTabs from './sections/AdminTabs'
import CreateUserDialog from './sections/CreateUserDialog'
import MobileGreeting from './sections/MobileGreeting'

type Filter = ListedRole | 'parent' | 'all'
type Row = { kind: 'user'; user: SchoolUser } | { kind: 'parent'; parent: SchoolParent }

const filters: Filter[] = ['all', 'teacher', 'admin', 'student', 'parent']

/** Пошук без урахування регістру й апострофів (ʼ, ’, ' пишуть по-різному). */
function normalize(text: string): string {
  return text.toLocaleLowerCase('uk').replace(/[ʼ’'`]/g, '')
}

function rowPerson(row: Row): SchoolUser | SchoolParent {
  return row.kind === 'user' ? row.user : row.parent
}

/** Як на бекенді: за прізвищем (без прізвища в кінці), потім за імʼям. */
function byName(a: Row, b: Row): number {
  const x = rowPerson(a)
  const y = rowPerson(b)
  if (!x.last_name !== !y.last_name) return x.last_name ? -1 : 1
  return (x.last_name ?? '').localeCompare(y.last_name ?? '', 'uk') || x.display_name.localeCompare(y.display_name, 'uk')
}

function ParentAccess({ parent }: { parent: SchoolParent }) {
  const { access } = t.parent
  if (!parent.is_active) return <span className="text-danger">{access.disabled}</span>
  if (!parent.last_login_at) return <span className="text-muted">{access.neverLoggedIn}</span>
  return <span className="text-safe">{access.active(shortDateLabel(parent.last_login_at))}</span>
}

export default function AdminUsersPage() {
  const [creating, setCreating] = useState(false)
  const [role, setRole] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const me = useCurrentUser()
  // Разом із вимкненими: їм можна повернути доступ.
  const users = useManagedUsersQuery(role === 'all' || role === 'parent' ? undefined : role, {
    refetchOnMountOrArgChange: true,
    skip: role === 'parent',
  })
  const parents = useSchoolParentsQuery(undefined, {
    refetchOnMountOrArgChange: true,
    skip: role !== 'all' && role !== 'parent',
  })
  const classes = useClassesQuery()

  const teacherClasses = (id: string) =>
    (classes.data ?? [])
      .filter((c) => c.teacher_ids.includes(id))
      .map((c) => c.name)
      .join(', ')

  // Батьків шукаємо й за імʼям дитини.
  const query = normalize(search.trim())
  const matches = (row: Row) =>
    !query ||
    [rowPerson(row), ...(row.kind === 'parent' ? row.parent.children : [])].some((p) =>
      normalize(userName(p)).includes(query),
    )
  const rows: Row[] = [
    ...(role === 'parent' ? [] : (users.data ?? []).map((user): Row => ({ kind: 'user', user }))),
    ...(role === 'all' || role === 'parent'
      ? (parents.data ?? []).map((parent): Row => ({ kind: 'parent', parent }))
      : []),
  ]
  const list = rows.filter(matches).sort(byName)
  const isLoading = users.isLoading || parents.isLoading
  const isError = users.isError || parents.isError

  return (
    <div className="flex min-h-screen">
      <AdminSidebar activeId="users" />
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminHeader
          onAddUser={() => setCreating(true)}
          title={t.title}
          search={{ value: search, onChange: setSearch, placeholder: t.search }}
        />
        <main className="flex flex-col gap-5 px-5 pt-6 pb-24 md:px-8 md:pb-8 xl:gap-6 xl:px-10 xl:py-8">
          <MobileGreeting title={t.title} />
          <p className="text-sm text-dim">{t.subtitle}</p>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div role="group" aria-label="Роль" className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
              {filters.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={role === value}
                  onClick={() => setRole(value)}
                  className={`h-10 rounded-lg px-4 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                    role === value ? 'bg-surface-2 text-accent shadow-[inset_0_0_0_1px_var(--color-line-strong)]' : 'text-muted'
                  }`}
                >
                  {value === 'all' ? t.filterAll : value === 'parent' ? t.parent.role : roleLabels[value]}
                </button>
              ))}
            </div>
            <div className="relative xl:hidden">
              <img
                src={iconSearch}
                alt=""
                width={18}
                height={18}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
              />
              <input
                type="search"
                aria-label={t.search}
                placeholder={t.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-12 w-full rounded-[10px] border border-line bg-surface pr-3 pl-10 text-sm text-parchment placeholder:text-dim focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none md:w-[260px]"
              />
            </div>
          </div>

          {isLoading && (
            <p role="status" className="text-sm text-muted">
              {loading}
            </p>
          )}
          {isError && (
            <p role="status" className="text-sm text-muted">
              {offline}
            </p>
          )}

          <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-5 xl:p-6">
            <p className="text-xs text-dim">{t.count(list.length)}</p>
            {list.length === 0 ? (
              <p className="text-sm text-muted">{t.empty}</p>
            ) : (
              <ul>
                {list.map((row, i) => {
                  const person = rowPerson(row)
                  return (
                    <li
                      key={person.id}
                      className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-3 ${i > 0 ? 'border-t border-line-soft' : ''}`}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-xs leading-4 font-semibold text-parchment">
                        {userInitials(person)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] leading-[22.5px] font-medium text-parchment">
                          {userName(person)}
                        </span>
                        {row.kind === 'user' ? (
                          <span className="block text-xs leading-4 text-dim">
                            {roleLabels[row.user.role]}
                            {row.user.role === 'teacher' &&
                              teacherClasses(row.user.id) &&
                              ` · ${teacherClasses(row.user.id)}`}
                            {!row.user.is_active && (
                              <span className="font-semibold text-danger"> · {accounts.inactive}</span>
                            )}
                          </span>
                        ) : (
                          <>
                            <span className="block truncate text-xs leading-4 text-dim">
                              {t.parent.role}
                              {row.parent.email && ` · ${row.parent.email}`}
                            </span>
                            <span className="mt-1 block text-xs leading-4 text-muted">
                              {row.parent.children.length === 0
                                ? t.parent.noChildren
                                : t.parent.children(
                                    row.parent.children
                                      .map((c) => (c.class_name ? `${userName(c)} (${c.class_name})` : userName(c)))
                                      .join(', '),
                                  )}
                            </span>
                            <span className="mt-1 block text-xs leading-4 font-semibold">
                              <ParentAccess parent={row.parent} />
                            </span>
                          </>
                        )}
                      </span>
                      {person.id !== me?.id && (
                        <AccountActions
                          userId={person.id}
                          name={userName(person)}
                          isActive={person.is_active}
                          adult={row.kind === 'parent' || row.user.role !== 'student'}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
          <p className="text-xs text-dim">{t.parentsNote}</p>
          <AdminDeletionQueue />
        </main>
      </div>
      <AdminTabs activeId="more" />
      <CreateUserDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
