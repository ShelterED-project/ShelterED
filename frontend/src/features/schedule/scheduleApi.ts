import { baseApi } from '@/shared/api/baseApi'
import { generateId } from '@/shared/lib/uuid'

// Разові зміни розкладу класу. Скасування, заміну й урок без уроку-матеріалу робить
// адміністрація (overrides), додатковий урок зі свого опублікованого уроку — вчитель класу
// (extra-lessons). Час — місцевий час школи, «HH:MM». Після змін сервер перебудовує пакет дня.

export interface Slot {
  id: string
  class_id: string
  subject_id: string
  /** ISO: 1 — понеділок */
  weekday: number
  starts_at: string
  ends_at: string
  valid_from: string
  valid_to: string | null
}

export interface Override {
  id: string
  class_id: string
  date: string
  kind: 'cancel' | 'replace' | 'extra'
  slot_id: string | null
  subject_id: string | null
  starts_at: string | null
  ends_at: string | null
  /** Додатковий урок вчителя */
  lesson_id: string | null
}

export type OverrideInput =
  | { kind: 'cancel'; date: string; slot_id: string }
  | { kind: 'replace'; date: string; slot_id: string; subject_id: string; starts_at: string; ends_at: string }
  | { kind: 'extra'; date: string; subject_id: string; starts_at: string; ends_at: string }

export interface ExtraLessonInput {
  date: string
  lesson_id: string
  starts_at?: string
  ends_at?: string
}

export const scheduleApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    slots: build.query<Slot[], string>({
      query: (classId) => `/classes/${classId}/schedule/slots`,
      providesTags: ['Schedule'],
    }),
    overrides: build.query<Override[], { classId: string; from: string; to: string }>({
      query: ({ classId, from, to }) => ({ url: `/classes/${classId}/schedule/overrides`, params: { from, to } }),
      providesTags: ['Schedule'],
    }),
    // id створює клієнт: повтор не створить другої зміни.
    createOverride: build.mutation<Override, { classId: string } & OverrideInput>({
      query: ({ classId, ...body }) => ({
        url: `/classes/${classId}/schedule/overrides`,
        method: 'POST',
        body: { id: generateId(), ...body },
      }),
      invalidatesTags: ['Schedule'],
    }),
    // Повертає слот до звичайного розкладу; прибирає і додатковий урок вчителя.
    deleteOverride: build.mutation<void, { classId: string; overrideId: string }>({
      query: ({ classId, overrideId }) => ({
        url: `/classes/${classId}/schedule/overrides/${overrideId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Schedule'],
    }),
    createExtraLesson: build.mutation<unknown, { classId: string } & ExtraLessonInput>({
      query: ({ classId, ...body }) => ({
        url: `/classes/${classId}/schedule/extra-lessons`,
        method: 'POST',
        body: { id: generateId(), ...body },
      }),
      invalidatesTags: ['Schedule'],
    }),
    deleteExtraLesson: build.mutation<void, { classId: string; extraId: string }>({
      query: ({ classId, extraId }) => ({
        url: `/classes/${classId}/schedule/extra-lessons/${extraId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Schedule'],
    }),
  }),
})

export const {
  useSlotsQuery,
  useOverridesQuery,
  useCreateOverrideMutation,
  useDeleteOverrideMutation,
  useCreateExtraLessonMutation,
  useDeleteExtraLessonMutation,
} = scheduleApi
