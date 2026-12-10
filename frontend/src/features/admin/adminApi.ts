import type { Alert } from '@/features/alerts/alertsApi'
import type { ClassOut, ClassRollCall } from '@/features/teacher/teacherApi'
import { baseApi } from '@/shared/api/baseApi'
import { generateId } from '@/shared/lib/uuid'

export type ListedRole = 'teacher' | 'admin' | 'student'

/** Користувач школи (GET /admin/users). Батьків у списку немає: вони не належать школі. */
export interface SchoolUser {
  id: string
  role: ListedRole
  display_name: string
  last_name: string | null
  school_id: string | null
  /** false — доступ вимкнено адміністрацією */
  is_active: boolean
}

/** Дитина батьків у цій школі */
export interface ParentChild {
  child_id: string
  display_name: string
  last_name: string | null
  class_id: string | null
  class_name: string | null
}

/** Батьки школи (GET /admin/parents): створені адміністрацією або привʼязані до учнів школи. */
export interface SchoolParent {
  id: string
  display_name: string
  last_name: string | null
  email: string | null
  /** Акаунт не вимкнено: батьки можуть увійти */
  is_active: boolean
  created_at: string
  /** Останній вхід; null — ще не входили (або так давно, що сесії вже стерто) */
  last_login_at: string | null
  /** Лише діти цієї школи; порожньо — ще нікого не привʼязали */
  children: ParentChild[]
}

export interface ClassFields {
  name: string
  grade: number
  /** «2026/2027» */
  academic_year: string
}

/** Локації школи для тривог: uid району, громади й міста зі словника alerts.in.ua; null — не вказано. */
export interface AlertLocations {
  alert_raion_uid: string | null
  alert_hromada_uid: string | null
  alert_city_uid: string | null
}

export interface SchoolAlertLocations extends AlertLocations {
  school_id: string
  /** Область (uid регіону alerts.in.ua); тут не змінюється */
  region_code: string
}

/** Чи працюють автоматичні тривоги школи (GET /alerts/log). */
export interface AlertSourceStatus {
  provider: string
  /** Токен API тривог налаштовано: опитування увімкнене */
  enabled: boolean
  /** Свіжий успіх опитування */
  available: boolean
  last_success_at: string | null
  last_attempt_at: string | null
  /** Тип помилки останньої невдалої спроби */
  last_error: string | null
  poll_interval_s: number
  region_code: string | null
  raion_uid: string | null
  hromada_uid: string | null
  city_uid: string | null
}

/** Перекличка класу під час тривоги */
export interface AlertClassRollCall {
  class_id: string
  class_name: string
  opened_at: string
  closed_at: string | null
  in_shelter: number
  safe: number
  /** Учнів у класі зараз */
  total: number
}

/** Тривога журналу з подробицями */
export interface AlertLogEntry extends Alert {
  location_type?: string | null
  location_uid?: string | null
  alert_type?: string | null
  /** Хто оголосив ручну тривогу */
  created_by_name: string | null
  class_name: string | null
  rollcalls: AlertClassRollCall[]
}

export interface AlertLog {
  source: AlertSourceStatus
  alerts: AlertLogEntry[]
}

/** Найбільша сторінка /admin/users, /admin/parents і /alerts на бекенді. */
const PAGE_LIMIT = 200

export const adminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    schoolUsers: build.query<SchoolUser[], ListedRole | undefined>({
      query: (role) => ({ url: '/admin/users', params: { limit: PAGE_LIMIT, ...(role ? { role } : {}) } }),
      providesTags: ['Users'],
    }),
    /** Усі користувачі школи разом із вимкненими (керування акаунтами) */
    managedUsers: build.query<SchoolUser[], ListedRole | undefined>({
      query: (role) => ({
        url: '/admin/users',
        params: { limit: PAGE_LIMIT, include_inactive: true, ...(role ? { role } : {}) },
      }),
      providesTags: ['Users'],
    }),
    // Вимкнення одразу обриває всі сесії користувача; себе вимкнути не можна (409).
    setUserActive: build.mutation<SchoolUser, { userId: string; isActive: boolean }>({
      query: ({ userId, isActive }) => ({ url: `/admin/users/${userId}`, method: 'PATCH', body: { is_active: isActive } }),
      invalidatesTags: ['Users', 'ClassStudents'],
    }),
    // Новий пароль дорослого; усі його сесії обриваються.
    setUserPassword: build.mutation<void, { userId: string; password: string }>({
      query: ({ userId, password }) => ({ url: `/admin/users/${userId}/password`, method: 'POST', body: { password } }),
    }),
    // Тег Users: після створення батьків через «Додати користувача» список оновлюється.
    schoolParents: build.query<SchoolParent[], void>({
      query: () => ({ url: '/admin/parents', params: { limit: PAGE_LIMIT } }),
      providesTags: ['Users'],
    }),
    alertLocations: build.query<SchoolAlertLocations, string>({
      query: (schoolId) => `/schools/${schoolId}/alert-locations`,
      providesTags: ['School'],
    }),
    // PUT замінює всі три поля (null — очистити), тож повтор нічого не ламає.
    saveAlertLocations: build.mutation<SchoolAlertLocations, { schoolId: string } & AlertLocations>({
      query: ({ schoolId, ...body }) => ({ url: `/schools/${schoolId}/alert-locations`, method: 'PUT', body }),
      invalidatesTags: ['School'],
    }),
    // id класу створює клієнт (UUID): повторний запит не створить другий клас.
    createClass: build.mutation<ClassOut, ClassFields>({
      query: (body) => ({ url: '/classes', method: 'POST', body: { id: generateId(), ...body } }),
      invalidatesTags: ['Classes'],
    }),
    updateClass: build.mutation<ClassOut, { classId: string } & Partial<ClassFields>>({
      query: ({ classId, ...body }) => ({ url: `/classes/${classId}`, method: 'PATCH', body }),
      invalidatesTags: ['Classes'],
    }),
    // Видаляється лише клас без учнів (інакше 409 CLASS_NOT_EMPTY).
    deleteClass: build.mutation<void, string>({
      query: (classId) => ({ url: `/classes/${classId}`, method: 'DELETE' }),
      invalidatesTags: ['Classes'],
    }),
    // Старий код перестає діяти одразу.
    newJoinCode: build.mutation<ClassOut, { classId: string; expiresInDays?: number }>({
      query: ({ classId, expiresInDays }) => ({
        url: `/classes/${classId}/join-code`,
        method: 'POST',
        body: expiresInDays ? { expires_in_days: expiresInDays } : {},
      }),
      invalidatesTags: ['Classes'],
    }),
    setClassTeacher: build.mutation<void, { classId: string; teacherId: string; assigned: boolean }>({
      query: ({ classId, teacherId, assigned }) => ({
        url: `/classes/${classId}/teachers/${teacherId}`,
        method: assigned ? 'PUT' : 'DELETE',
      }),
      invalidatesTags: ['Classes'],
    }),
    /** Журнал тривог школи, від нових до старих. from і to — дати за Києвом, включно. */
    alertJournal: build.query<Alert[], { from: string; to: string }>({
      query: ({ from, to }) => ({ url: '/alerts', params: { from, to, limit: PAGE_LIMIT } }),
    }),
    /** Журнал подій тривог: стан джерела тривог і тривоги з перекличками. Дати за Києвом, включно. */
    alertLog: build.query<AlertLog, { from: string; to: string }>({
      query: ({ from, to }) => ({ url: '/alerts/log', params: { from, to, limit: PAGE_LIMIT } }),
    }),
    /**
     * Поточна перекличка всіх класів школи одним запитом-обгорткою: загальношкільного
     * ендпоінта немає (B12.5), тож сумуємо по класах. Клас без звʼязку — просто без даних.
     */
    schoolRollCalls: build.query<ClassRollCall[], string[]>({
      async queryFn(classIds, _api, _extra, baseQuery) {
        const results = await Promise.all(classIds.map((id) => baseQuery(`/classes/${id}/rollcall/current`)))
        const failed = results.find((r) => r.error)
        if (failed?.error && results.every((r) => r.error)) return { error: failed.error }
        return { data: results.filter((r) => !r.error).map((r) => r.data as ClassRollCall) }
      },
    }),
  }),
})

export const {
  useSchoolUsersQuery,
  useSchoolParentsQuery,
  useManagedUsersQuery,
  useSetUserActiveMutation,
  useSetUserPasswordMutation,
  useAlertLocationsQuery,
  useSaveAlertLocationsMutation,
  useCreateClassMutation,
  useUpdateClassMutation,
  useDeleteClassMutation,
  useNewJoinCodeMutation,
  useSetClassTeacherMutation,
  useAlertJournalQuery,
  useAlertLogQuery,
  useSchoolRollCallsQuery,
} = adminApi
