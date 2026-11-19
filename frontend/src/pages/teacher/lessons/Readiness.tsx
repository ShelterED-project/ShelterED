import iconOk from '@/assets/parent/check.svg'
import iconWarn from '@/assets/teacher/editor-warn.svg'
import type { LessonOut } from '@/features/teacher/lessonEditorApi'
import { bytesLabel } from '@/pages/settings/content'
import { workspace } from './content'
import { partModules } from './lessonStructure'
import { panel } from './styles'

const t = workspace.readiness

/**
 * Ліміт пакета на день (бекенд PACK_MAX_DAY_BYTES, 50 МБ): урок — частина пакета, тож він не може
 * бути більшим. Сервер перевіряє це при публікації й призначенні; тут — орієнтир для вчителя.
 */
const PACK_DAY_LIMIT_BYTES = 50 * 1024 * 1024
/** Рекомендація: укриттєва частина — до 10 хвилин (поки учні чекають у сховищі). */
const SHELTER_MAX_MINUTES = 10

function megabytes(bytes: number): string {
  return (bytes / 1024 / 1024).toLocaleString('uk-UA', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
}

type Check = { label: string; ok: boolean }

function checksOf(lesson: LessonOut): Check[] {
  const shelter = partModules(lesson, 'shelter')
  const shelterMinutes = shelter.reduce((sum, m) => sum + m.duration_min, 0)
  const hasVideo = lesson.modules.some((m) => m.cards.some((c) => c.kind === 'video'))
  return [
    // Без тексту для укриття сервер урок не опублікує (LESSON_NOT_PUBLISHABLE).
    { label: t.shelterText, ok: lesson.shelter_part.trim().length > 0 },
    { label: t.shelterModules, ok: shelter.length > 0 },
    { label: t.shelterMinutes(shelterMinutes), ok: shelterMinutes <= SHELTER_MAX_MINUTES },
    // Відео поки не завантажуються з редактора; якщо є — субтитри перевіряє сервер.
    hasVideo ? { label: t.videos, ok: false } : { label: t.noSound, ok: true },
    ...(lesson.tests.length > 0
      ? [{ label: t.testQuestions, ok: lesson.tests.every((x) => x.questions.length > 0) }]
      : []),
  ]
}

/** Права колонка: розмір уроку відносно пакета дня і перевірки перед публікацією. */
export default function Readiness({ lesson }: { lesson: LessonOut }) {
  const pct = Math.min(100, Math.round((lesson.size_bytes / PACK_DAY_LIMIT_BYTES) * 100))
  return (
    <>
      <section aria-labelledby="readiness-title" className={`${panel} gap-2`}>
        <h2 id="readiness-title" className="font-heading text-xl leading-7 tracking-[-0.2px] text-parchment">
          {t.title}
        </h2>
        <div className="flex items-end justify-between gap-3 pt-2">
          <span className="text-sm leading-5 text-muted">{t.size}</span>
          <span className="flex items-baseline gap-1">
            {/* Маленький текстовий урок — у КБ: «0,0 МБ» вводило б в оману. */}
            <span className="font-heading text-2xl leading-8 tracking-[-0.24px] text-parchment">
              {bytesLabel(lesson.size_bytes)}
            </span>
            <span className="text-sm leading-5 text-dim">
              {t.sizeLimit(megabytes(PACK_DAY_LIMIT_BYTES).replace(',0', ''))}
            </span>
          </span>
        </div>
        <span
          role="progressbar"
          aria-label={t.size}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="block h-2 rounded-full bg-line-soft"
        >
          <span
            className="block h-2 rounded-full bg-accent"
            style={{ width: `${Math.max(pct, lesson.size_bytes > 0 ? 2 : 0)}%` }}
          />
        </span>
        <p className="text-xs leading-4 text-dim">{t.sizeNote}</p>
        <ul className="flex flex-col gap-2.5 pt-2">
          {checksOf(lesson).map((check) => (
            <li key={check.label} className="flex items-start gap-2.5">
              <img src={check.ok ? iconOk : iconWarn} alt="" width={16} height={16} className="mt-0.5 shrink-0" />
              <span className={`text-sm leading-5 ${check.ok ? 'text-parchment' : 'text-accent'}`}>{check.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="after-title" className={`${panel} gap-3`}>
        <h2 id="after-title" className="font-heading text-xl leading-7 tracking-[-0.2px] text-parchment">
          {t.after}
        </h2>
        <ul className="flex flex-col gap-2">
          {t.afterItems(lesson.version).map((item) => (
            <li key={item} className="text-sm leading-5 text-muted">
              • {item}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
