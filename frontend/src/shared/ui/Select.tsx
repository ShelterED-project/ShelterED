import type { SelectHTMLAttributes } from 'react'
import iconChevron from '@/assets/parent/chevron-down.svg'

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  /** Розміщення в макеті (ширина, flex); вигляд самого поля — className */
  wrapperClassName?: string
  /** Невелике поле (h-10, вузьке): стрілка ближче до краю */
  compact?: boolean
}

/** Стрілка списку: у стандартної браузерної стрілки немає відступу від правого краю. */
export function SelectChevron({ compact = false, disabled = false }: { compact?: boolean; disabled?: boolean }) {
  return (
    <img
      src={iconChevron}
      alt=""
      width={16}
      height={16}
      className={`pointer-events-none absolute top-1/2 -translate-y-1/2 rotate-90 ${compact ? 'right-2.5' : 'right-4'} ${disabled ? 'opacity-50' : ''}`}
    />
  )
}

/** Список вибору з власною стрілкою. Вигляд поля задає className, як у звичайного select. */
export default function Select({ className = '', wrapperClassName = '', compact = false, children, ...select }: Props) {
  return (
    <div className={`relative ${wrapperClassName}`}>
      <select {...select} className={`w-full appearance-none ${className} ${compact ? 'pr-8' : 'pr-11'}`}>
        {children}
      </select>
      <SelectChevron compact={compact} disabled={select.disabled} />
    </div>
  )
}
