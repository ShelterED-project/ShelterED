import iconBell from '@/assets/parent/nav-notifications.svg'

// Розділу сповіщень ще немає, тож без позначки «є нове».
export default function BellButton() {
  return (
    <button
      type="button"
      aria-label="Сповіщення (незабаром)"
      title="Незабаром"
      disabled
      className="relative cursor-not-allowed opacity-50 flex size-11 shrink-0 items-center justify-center rounded-xl border border-line focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
    >
      <img src={iconBell} alt="" width={20} height={20} />
    </button>
  )
}
