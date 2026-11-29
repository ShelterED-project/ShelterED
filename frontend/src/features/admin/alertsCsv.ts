import type { Alert } from '@/features/alerts/alertsApi'
import { alertMinutes } from './useSchoolOverview'

function cell(value: string | number | boolean | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value)
  // Формули Excel (=, +, -, @) не виконуємо: префікс «'» (CSV injection).
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Час у поясі Києва «2026-10-14 10:35», як у журналі на сторінці (а не UTC з ISO). */
function kyivTime(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleString('sv-SE', {
    timeZone: 'Europe/Kyiv',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Журнал тривог у CSV для Excel: UTF-8 з BOM (інакше кирилиця ламається), час за Києвом.
 * Файл формується на пристрої, на сервер нічого не йде.
 */
export function downloadAlertsCsv(alerts: Alert[], classNames: Map<string, string>, fileName: string) {
  const header = ['started_at', 'ended_at', 'duration_min', 'is_drill', 'source', 'class', 'location']
  const rows = alerts.map((a) => [
    kyivTime(a.started_at),
    kyivTime(a.ended_at),
    alertMinutes(a),
    a.is_drill,
    a.source,
    a.class_id ? (classNames.get(a.class_id) ?? a.class_id) : '',
    a.location_title,
  ])
  const csv = [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
