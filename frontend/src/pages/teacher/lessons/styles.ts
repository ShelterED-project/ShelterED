// Спільні класи форм редактора уроків: великі поля й кнопки (зручно на планшеті).

export const field =
  'h-11 rounded-[10px] border border-line bg-surface px-3 text-[15px] text-parchment placeholder:text-dim focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'

export const textarea =
  'min-h-24 rounded-[10px] border border-line bg-surface px-3 py-2 text-[15px] leading-[22.5px] text-parchment placeholder:text-dim focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'

export const primaryButton =
  'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[10px] bg-accent px-5 text-[15px] font-semibold whitespace-nowrap text-oil focus-visible:ring-2 focus-visible:ring-parchment focus-visible:outline-none disabled:opacity-50'

export const secondaryButton =
  'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-line-strong px-5 text-[15px] font-semibold whitespace-nowrap text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-50'

export const dangerButton =
  'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-semibold whitespace-nowrap text-muted hover:bg-surface-2 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-50'

export const card = 'flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5 md:p-6'

// Редактор у три колонки (макет «Новий урок»).
export const panel = 'flex flex-col rounded-[22px] border border-line bg-surface p-5'
export const darkField =
  'h-11 rounded-[10px] border border-line bg-oil px-3 text-sm font-semibold text-parchment focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60'
export const darkTextarea =
  'min-h-[72px] rounded-[12px] border border-line bg-oil px-4 py-3 text-[17px] leading-[25.5px] text-parchment placeholder:text-dim focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:outline-none disabled:opacity-60'
export const eyebrow = 'text-xs leading-4 font-semibold tracking-[0.96px] text-accent uppercase'
export const dashedButton =
  'flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-dashed border-line-strong text-xs leading-4 font-semibold text-parchment hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-50'
export const segmentGroup = 'flex shrink-0 rounded-xl border border-line bg-surface p-1'
export const segment = (active: boolean) =>
  `h-9 rounded-lg px-4 text-sm leading-5 font-semibold focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-60 ${
    active ? 'bg-surface-2 text-accent ring-1 ring-line-strong ring-inset' : 'text-muted'
  }`
