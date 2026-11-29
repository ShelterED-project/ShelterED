import checkIcon from '@/assets/landing/icon-check.svg'
import heroIllustration from '@/assets/landing/hero-illustration.svg'
import mole from '@/assets/landing/mole.svg'
import Button from '@/shared/ui/Button'
import { signIn } from '../content'

type MapPointProps = {
  label: string
  /** Центр точки у % від мапи (як і пунктир у hero-illustration.svg, масштабується разом з нею) */
  left: string
  top: string
  state: 'done' | 'unknown' | 'here'
  /**
   * Де стоїть підпис: від лівого краю мапи (праворуч від точки) або від правого (ліворуч від точки).
   * Пунктир масштабується з мапою (%), а точка й текст ні (px), тож межа — max() з обох: текст
   * не перетинає маршрут і не налазить на точку на жодній ширині.
   */
  labelAt: { left: string } | { right: string }
}

function MapPoint({ label, left, top, state, labelAt }: MapPointProps) {
  const toLeft = 'right' in labelAt
  return (
    <>
      <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left, top }}>
        {state === 'done' && (
          <span className="flex size-10 items-center justify-center rounded-full bg-accent">
            <img src={checkIcon} alt="" width={16} height={16} />
          </span>
        )}
        {state === 'unknown' && (
          <span className="block size-10 rounded-full border-2 border-dashed border-muted bg-surface" />
        )}
        {state === 'here' && (
          <span className="flex size-12 items-center justify-center rounded-full border-4 border-parchment bg-oil">
            <span className="size-10 rounded-full shadow-[0_0_24px_5px_rgba(242,178,92,0.35)]" />
          </span>
        )}
      </div>
      <span
        className={`absolute flex -translate-y-1/2 flex-col gap-1 text-xs font-semibold sm:text-sm whitespace-nowrap text-parchment ${
          toLeft ? 'items-end' : 'items-start'
        }`}
        style={{ ...labelAt, top }}
      >
        {label}
        {state === 'unknown' && (
          <span className="rounded-md bg-parchment px-2 py-0.5 text-[11px] font-semibold text-oil sm:text-xs">незвідано</span>
        )}
      </span>
    </>
  )
}

export default function Hero() {
  return (
    <section className="mx-auto flex max-w-[1296px] flex-col items-stretch gap-12 px-5 pt-12 pb-16 md:px-8 lg:flex-row lg:items-center lg:gap-16 lg:pt-20 lg:pb-24 xl:px-[72px]">
      <div className="flex flex-1 flex-col items-start">
        <h1 className="mt-6 font-heading text-[32px] leading-[1.2] tracking-[-0.5px] text-parchment md:text-[44px] xl:text-[48px]">
          Пропущена тема — не провал, а незвідана ділянка.
        </h1>
        <p className="mt-5 max-w-[560px] text-[17px] leading-7 text-muted md:text-[19px]">
          ShelterED перетворює час в укритті на тихе й безпечне навчання. Урок продовжується навіть тоді, коли зникли
          світло і зв’язок, — а Кріт із ліхтариком веде маршрутом тем.
        </p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
          <Button to={signIn.student.to} variant="primary" className="min-h-14 px-7 py-3 text-center whitespace-normal">
            {signIn.student.label}
          </Button>
          <Button to={signIn.adult.to} variant="outline" className="min-h-14 px-7 py-3 text-center whitespace-normal">
            {signIn.adult.label}
          </Button>
        </div>
        <p className="mt-4 text-sm text-dim">
          {signIn.hint}{' '}
          <a href="#roles" className="rounded font-semibold text-muted underline-offset-4 hover:text-parchment hover:underline">
            {signIn.howLink} →
          </a>
        </p>
      </div>

      <div className="relative aspect-[520/540] w-full max-w-[520px] self-center overflow-hidden rounded-[28px] border border-line bg-surface lg:shrink-0 lg:basis-[520px]">
        <img src={heroIllustration} alt="" className="absolute inset-0 size-full max-w-none" />
        <span className="absolute top-3 left-3 rounded-full bg-line-soft px-2.5 py-1 text-[11px] font-bold text-accent sm:top-5 sm:left-5 sm:px-3 sm:py-1.5 sm:text-xs">
          Режим укриття · офлайн
        </span>
        <MapPoint label="Натуральні числа" left="12%" top="61.7%" state="done" labelAt={{ left: 'max(23%, calc(12% + 28px))' }} />
        <MapPoint label="Дроби" left="26%" top="45.8%" state="done" labelAt={{ right: 'calc(74% + 28px)' }} />
        <MapPoint label="Десяткові" left="50%" top="31.8%" state="unknown" labelAt={{ right: 'max(56%, calc(50% + 28px))' }} />
        <MapPoint label="Відсотки · ти тут" left="40.7%" top="17.6%" state="here" labelAt={{ left: 'max(53%, calc(40.7% + 32px))' }} />
        <div className="absolute right-4 bottom-4 left-4 flex items-end gap-3">
          <img src={mole} alt="Кріт — маскот ShelterED" width={96} height={96} className="size-12 shrink-0 drop-shadow-[0_0_7px_rgba(242,178,92,0.35)] sm:size-24" />
          <p className="flex-1 rounded-[18px] rounded-bl-[4px] border border-line bg-surface-2 px-4 py-3 font-mole text-base leading-[1.25] font-semibold text-parchment sm:text-[22px]">
            Пропустили «Десяткові»? Повернімось разом — я поруч.
          </p>
        </div>
      </div>
    </section>
  )
}
