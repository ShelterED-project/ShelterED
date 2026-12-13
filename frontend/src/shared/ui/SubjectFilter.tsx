import Select from './Select'

type Props = {
  subjects: string[]
  value: string
  onChange: (value: string) => void
  /** Підпис для читача екрана */
  label: string
  /** Перший пункт: без фільтра */
  allLabel: string
}

/** Фільтр за предметом над блоками сторінки. Один предмет — фільтрувати нема чого, не показуємо. */
export default function SubjectFilter({ subjects, value, onChange, label, allLabel }: Props) {
  if (subjects.length < 2) return null
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      wrapperClassName="md:max-w-xs"
      className="h-12 rounded-[10px] border border-line bg-surface pl-4 text-base font-semibold text-parchment focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
    >
      <option value="">{allLabel}</option>
      {subjects.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </Select>
  )
}
