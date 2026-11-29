import { useEffect } from 'react'
import { useLocation } from 'react-router'

// Шлях кожного запису історії браузера за його номером (history.state.idx від React Router):
// так «Назад» знає, куди веде крок назад, і не повертає на сторінку, з якої одразу перекине.
const paths = new Map<number, string>()

function currentIdx(): number {
  return (window.history.state as { idx?: number } | null)?.idx ?? 0
}

/** Записує шлях поточного запису історії. Викликати один раз у кореневому layout. */
export function useNavHistory() {
  // key змінюється з кожним переходом, навіть на той самий шлях.
  const { key, pathname } = useLocation()
  useEffect(() => {
    paths.set(currentIdx(), pathname)
  }, [key, pathname])
}

/** Шлях попереднього запису історії в цьому сеансі вкладки (undefined — невідомо). */
export function previousPath(): string | undefined {
  return paths.get(currentIdx() - 1)
}
