import iconClock from '@/assets/parent/clock-sm.svg'
import DeliveryNote from '@/features/roll-call/DeliveryNote'
import { useRollCall } from '@/features/roll-call/useRollCall'
import type { RollCallStatus } from '@/features/roll-call/types'
import { useOnline } from '@/features/sync/useConnection'
import { checkIn } from '../content'

const STATUS_LABELS: Record<RollCallStatus, string> = {
  in_shelter: checkIn.shelter,
  safe: checkIn.safe,
}

export default function CheckIn() {
  const { lastStatus, delivery, error, mark } = useRollCall()
  const online = useOnline()

  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-5 xl:p-6">
      <h2 className="font-heading text-xl leading-7 text-parchment xl:text-[22px]">{checkIn.title}</h2>
      <p className="text-sm leading-5 text-muted">{checkIn.text}</p>

      <button
        type="button"
        onClick={() => mark('in_shelter')}
        className="h-14 rounded-[10px] bg-accent text-base font-semibold text-oil focus-visible:ring-2 focus-visible:ring-parchment/60 focus-visible:outline-none"
      >
        {checkIn.shelter}
      </button>
      <button
        type="button"
        onClick={() => mark('safe')}
        className="h-14 rounded-[10px] border border-line-strong text-base font-semibold text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
      >
        {checkIn.safe}
      </button>

      {error && (
        <p role="alert" className="text-sm font-semibold text-accent">
          {error}
        </p>
      )}

      <DeliveryNote status={lastStatus} delivery={delivery} labels={STATUS_LABELS} />

      {!online && (
        <p className="flex items-start gap-2 text-xs text-dim">
          <img src={iconClock} alt="" width={16} height={16} className="mt-0 shrink-0" />
          {checkIn.offlineNote}
        </p>
      )}
    </section>
  )
}
