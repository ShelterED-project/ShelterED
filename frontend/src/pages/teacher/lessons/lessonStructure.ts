import type { LessonOut, ModuleOut, ModulePart } from '@/features/teacher/lessonEditorApi'

/** Що відкрито в центральній колонці. addCard — одразу перейти до нової картки модуля. */
export type Selection =
  | { kind: 'module'; id: string; addCard?: boolean }
  | { kind: 'test'; id: string; question: string | 'new' | null }
  | null

/** Модулі однієї частини за порядком (сервер віддає їх уже так, але не покладаємося). */
export function partModules(lesson: LessonOut, part: ModulePart): ModuleOut[] {
  return lesson.modules.filter((m) => m.part === part).sort((a, b) => a.position - b.position)
}

/** Номер модуля в уроці (спершу укриттєві): так його бачить і учень. */
export function moduleNumber(lesson: LessonOut, id: string): number {
  return [...partModules(lesson, 'shelter'), ...partModules(lesson, 'main')].findIndex((m) => m.id === id) + 1
}
