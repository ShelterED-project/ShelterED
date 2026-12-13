import { useState } from 'react'

/**
 * Вибраний предмет зі списку назв. '' — усі предмети; предмет, якого вже немає в списку
 * (інша дитина, оновилися дані), теж означає «усі».
 */
export function useSubjectFilter(names: Iterable<string>) {
  const subjects = [...new Set(names)].sort((a, b) => a.localeCompare(b, 'uk'))
  const [picked, setPicked] = useState('')
  const subject = subjects.includes(picked) ? picked : ''
  return { subjects, subject, setSubject: setPicked }
}
