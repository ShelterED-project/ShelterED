import iconBattery from '@/assets/shelter/battery.svg'
import { useOnline } from '@/features/sync/useConnection'
import Brand from '@/shared/ui/Brand'
import { header } from '../content'

const chip = 'flex items-center gap-1.5 rounded-full bg-line-soft px-3 py-1.5 text-xs font-bold whitespace-nowrap text-accent'

export default function ShelterHeader({ pending }: { pending: number }) {
  const online = useOnline()
  return (
    <header className="border-b border-line-soft bg-oil">
      <div className="mx-auto flex h-16 max-w-[1296px] items-center justify-between gap-3 px-5 md:px-8 xl:h-20 xl:px-10">
        <div className="flex items-center gap-3">
          <Brand size="app" />
          <span className="hidden rounded-full border border-accent/50 px-3 py-1.5 text-xs font-bold whitespace-nowrap text-accent md:block">
            {header.quiet}
          </span>
        </div>
        <div className="flex items-center gap-2 md:gap-3">
          <div className="flex items-center gap-2">
            <span className={online ? chip.replace('text-accent', 'text-safe') : chip}>
              <span className={`size-1.5 rounded-full ${online ? 'bg-safe' : 'bg-accent'}`} />
              {online ? header.online : header.offline}
            </span>
            <span className={`${chip} hidden md:flex`}>
              <span className="size-1.5 rounded-full bg-accent" />
              {pending} в черзі
            </span>
          </div>
          <p className="hidden items-center gap-1.5 text-xs text-dim md:flex">
            <img src={iconBattery} alt="" width={20} height={20} />
            {header.battery}
          </p>
        </div>
      </div>
    </header>
  )
}
