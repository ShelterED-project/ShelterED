import iconClock from '@/assets/parent/clock-sm.svg'
import iconLantern from '@/assets/shelter/lantern-dark.svg'
import DeliveryNote from '@/features/roll-call/DeliveryNote'
import { useRollCall } from '@/features/roll-call/useRollCall'
import type { RollCallStatus } from '@/features/roll-call/types'
import { useOnline } from '@/features/sync/useConnection'
import { checkIn } from '../content'

const STATUS_LABELS: Record<RollCallStatus, string> = {
  in_shelter: checkIn.shelter,
  safe: checkIn.safe,
}

export default function CheckInCard() {
  const { lastStatus, delivery, error, mark, session } = useRollCall()
  const online = useOnline()
  // Сервер відповів, що переклички немає (напр. після відбою): кнопки не показуємо.
  // Без відповіді (офлайн) кнопки лишаються: відмітка збережеться в черзі.
  const noSession = session === null && !lastStatus
  const openedAt = session?.openedAt
    ? new Date(session.openedAt).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
    : null
  const who = session
    ? [session.isDrill ? checkIn.drill : checkIn.real, openedAt && checkIn.openedAt(openedAt)].filter(Boolean).join(' · ')
    : null

  return (
    <section className="flex flex-col gap-[11.5px] rounded-3xl border border-line bg-surface p-5 xl:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-heading text-xl leading-7 tracking-[-0.2px] text-parchment xl:text-[22px] xl:tracking-[-0.22px]">
          {checkIn.title}
        </h2>
        {who && <p className="text-xs leading-4 text-dim">{who}</p>}
      </div>
      {noSession ? (
        <p className="text-sm leading-5 text-muted">{checkIn.none}</p>
      ) : (
        <>
          <p className="text-sm leading-5 text-muted">{checkIn.text}</p>

          <div className="flex flex-col gap-4 py-1">
            <button
              type="button"
              onClick={() => mark('in_shelter')}
              className="flex h-14 items-center justify-center gap-2 rounded-[10px] bg-accent text-base leading-6 font-bold text-oil shadow-[0_0_24px_5px_rgba(242,178,92,0.35)] focus-visible:ring-2 focus-visible:ring-parchment/60 focus-visible:outline-none"
            >
              <img src={iconLantern} alt="" width={24} height={24} />
              {checkIn.shelter}
            </button>
            <button
              type="button"
              onClick={() => mark('safe')}
              className="flex h-14 items-center justify-center rounded-[10px] border border-line-strong text-base leading-6 font-semibold text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              {checkIn.safe}
            </button>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm font-semibold text-accent">
          {error}
        </p>
      )}

      <DeliveryNote status={lastStatus} delivery={delivery} labels={STATUS_LABELS} />

      {!online && !noSession && (
        <p className="flex items-center gap-2 text-xs leading-4 text-dim">
          <img src={iconClock} alt="" width={16} height={16} className="shrink-0" />
          {checkIn.note}
        </p>
      )}
    </section>
  )
}
