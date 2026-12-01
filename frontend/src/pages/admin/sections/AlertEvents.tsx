import type { AlertLogEntry } from '@/features/admin/adminApi'
import { shortDateLabel, timeLabel } from '@/shared/lib/date'
import { alertEvents as t, alarms } from '../content'

type Kind = 'start' | 'rollOpen' | 'rollClose' | 'end'

interface Event {
  key: string
  at: string
  kind: Kind
  title: string
  detail?: string
  drill: boolean
}

/** Для подій в одну хвилину: новіші першими й у логічному порядку (відбій над закриттям). */
const ORDER: Record<Kind, number> = { end: 3, rollClose: 2, rollOpen: 1, start: 0 }
const DOT: Record<Kind, string> = { start: 'bg-danger', end: 'bg-safe', rollOpen: 'bg-accent', rollClose: 'bg-dim' }

function startEvent(a: AlertLogEntry): Event {
  const where = a.source === 'manual' ? a.class_name : (a.location_title ?? alarms.wholeSchool)
  const title =
    a.source === 'manual'
      ? t.startManual(a.is_drill)
      : t.startApi((a.alert_type && t.types[a.alert_type]) || t.unknownType)
  const detail = [where, a.created_by_name && t.by(a.created_by_name), a.rollcalls.length === 0 && t.noRollCall]
    .filter(Boolean)
    .join(' · ')
  return { key: `${a.id}:start`, at: a.started_at, kind: 'start', title, detail, drill: a.is_drill }
}

function toEvents(alerts: AlertLogEntry[]): Event[] {
  const events: Event[] = []
  for (const a of alerts) {
    events.push(startEvent(a))
    for (const rc of a.rollcalls) {
      const marks = t.marks(rc.in_shelter, rc.safe, rc.total)
      events.push({
        key: `${a.id}:${rc.class_id}:open`,
        at: rc.opened_at,
        kind: 'rollOpen',
        title: rc.closed_at ? t.rollOpen(rc.class_name) : t.rollNow(rc.class_name),
        detail: rc.closed_at ? undefined : marks,
        drill: a.is_drill,
      })
      if (rc.closed_at) {
        events.push({
          key: `${a.id}:${rc.class_id}:close`,
          at: rc.closed_at,
          kind: 'rollClose',
          title: t.rollClosed(rc.class_name),
          detail: marks,
          drill: a.is_drill,
        })
      }
    }
    if (a.ended_at) {
      const where = a.source === 'manual' ? a.class_name : (a.location_title ?? alarms.wholeSchool)
      events.push({ key: `${a.id}:end`, at: a.ended_at, kind: 'end', title: t.end, detail: where ?? undefined, drill: a.is_drill })
    }
  }
  return events.sort((x, y) => y.at.localeCompare(x.at) || ORDER[y.kind] - ORDER[x.kind])
}

/** Журнал подій тривог: початок, переклички класів з відмітками, відбій — від нових до старих. */
export default function AlertEvents({ alerts }: { alerts: AlertLogEntry[] }) {
  const events = toEvents(alerts)
  return (
    <section
      aria-labelledby="alert-events-title"
      className="flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5 xl:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="alert-events-title" className="font-heading text-xl leading-7 text-parchment xl:text-[22px]">
          {t.title}
        </h2>
        <p className="text-sm text-dim">{t.subtitle}</p>
      </div>
      {events.length === 0 ? (
        <p className="text-sm text-muted">{t.empty}</p>
      ) : (
        <ol className="flex flex-col">
          {events.map((e) => (
            <li key={e.key} className="flex gap-3 border-t border-line-soft py-3 first:border-t-0 first:pt-0">
              <span className="w-[86px] shrink-0 text-sm leading-5 text-dim tabular-nums">
                {shortDateLabel(e.at)} {timeLabel(e.at)}
              </span>
              <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${DOT[e.kind]}`} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-sm leading-5 font-semibold text-parchment">
                  {e.title}
                  {e.drill && e.kind !== 'start' && <span className="font-normal text-dim"> · {alarms.drill}</span>}
                </p>
                {e.detail && <p className="text-sm leading-5 text-muted">{e.detail}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
