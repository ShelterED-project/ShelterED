import { Link } from 'react-router'
import type { AlertSourceStatus } from '@/features/admin/adminApi'
import { dateTimeLabel } from '@/shared/lib/date'
import { alertSource as t, navRoutes } from '../content'

/** Чи працюють автоматичні тривоги школи: опитування API тривог, остання помилка, локації. */
export default function AlertSourceCard({ source }: { source: AlertSourceStatus }) {
  const state = !source.enabled ? 'off' : source.available ? 'ok' : 'down'
  const dot = { ok: 'bg-safe', down: 'bg-danger', off: 'bg-dim' }[state]
  const status =
    state === 'off'
      ? t.off
      : state === 'ok'
        ? t.ok(source.last_success_at ? dateTimeLabel(source.last_success_at) : '—')
        : t.down(source.last_success_at ? dateTimeLabel(source.last_success_at) : null)
  const locations = [
    [t.region, source.region_code],
    [t.raion, source.raion_uid],
    [t.hromada, source.hromada_uid],
    [t.city, source.city_uid],
  ] as const

  return (
    <section
      aria-labelledby="alert-source-title"
      className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-5 xl:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="alert-source-title" className="font-heading text-xl leading-7 text-parchment xl:text-[22px]">
          {t.title}
        </h2>
        <span className="text-xs text-dim">
          {source.provider}
          {source.enabled && ` · ${t.interval(source.poll_interval_s)}`}
        </span>
      </div>
      <p role="status" className="flex items-start gap-2 text-sm leading-5 text-parchment">
        <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${dot}`} />
        {status}
      </p>
      {source.enabled && state === 'down' && source.last_error && (
        <p className="text-sm text-muted">{t.error(source.last_error)}</p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-dim">
        <span>{t.locations}:</span>
        {locations.map(([label, uid]) => (
          <span key={label}>
            {label} <span className="text-parchment">{uid ?? t.notSet}</span>
          </span>
        ))}
        <Link
          to={navRoutes.settings ?? '/admin/settings'}
          className="font-semibold text-accent hover:underline focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
        >
          {t.settings}
        </Link>
      </div>
    </section>
  )
}
