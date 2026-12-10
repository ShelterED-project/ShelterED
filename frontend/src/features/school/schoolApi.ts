import { baseApi } from '@/shared/api/baseApi'

// Учні класу для вчителя класу й адміна школи: список, скидання PIN, код привʼязки батьків,
// дорослі з доступом до дитини.

export interface ClassStudent {
  student_id: string
  display_name: string
  last_name: string | null
  /** false — доступ вимкнено (фейковий учень): не входить, не потрапляє в перекличку */
  is_active: boolean
}

export interface ParentLinkCode {
  /** Одноразовий код, батьки вводять його в кабінеті */
  code: string
  expires_at: string
}

/** Ким дорослий доводиться дитині (вказують батьки під час привʼязки) */
export type ParentRelation = 'mother' | 'father' | 'grandparent' | 'sibling' | 'guardian' | 'other'

/** Дорослий, привʼязаний до дитини (GET /students/{id}/guardians) */
export interface Guardian {
  parent_id: string
  display_name: string
  last_name: string | null
  /** Лише для вчителя й адміністрації; іншим батькам — null */
  email: string | null
  /** null — привʼязано до появи поля */
  relation: ParentRelation | null
  linked_at: string
}

export const schoolApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    classStudents: build.query<ClassStudent[], string>({
      query: (classId) => `/classes/${classId}/students`,
      providesTags: (_result, _error, classId) => [{ type: 'ClassStudents', id: classId }],
    }),
    // Вимкнення обриває сесії учня; учень лишається в списку класу, щоб повернути доступ.
    setStudentActive: build.mutation<void, { classId: string; studentId: string; isActive: boolean }>({
      query: ({ classId, studentId, isActive }) => ({
        url: `/classes/${classId}/students/${studentId}`,
        method: 'PATCH',
        body: { is_active: isActive },
      }),
      invalidatesTags: (_result, _error, { classId }) => [{ type: 'ClassStudents', id: classId }, 'Users'],
    }),
    // Наступний вхід учня задасть новий PIN; усі його сесії перестають діяти.
    resetStudentPin: build.mutation<void, { classId: string; studentId: string }>({
      query: ({ classId, studentId }) => ({
        url: `/classes/${classId}/students/${studentId}/pin-reset`,
        method: 'POST',
      }),
    }),
    // Кожен виклик видає новий код (7 днів); попередні коди лишаються дійсними до терміну.
    createParentLinkCode: build.mutation<ParentLinkCode, string>({
      query: (studentId) => ({ url: `/students/${studentId}/parent-link-codes`, method: 'POST' }),
    }),
    // Бачать вчитель класу, адмін школи й батьки цієї дитини.
    guardians: build.query<Guardian[], string>({
      query: (studentId) => `/students/${studentId}/guardians`,
      providesTags: (_result, _error, studentId) => [{ type: 'Guardians', id: studentId }],
    }),
    // Відвʼязує вчитель класу або адмін; ідемпотентно. Users: список батьків в адмінці.
    unlinkGuardian: build.mutation<void, { studentId: string; parentId: string }>({
      query: ({ studentId, parentId }) => ({ url: `/students/${studentId}/guardians/${parentId}`, method: 'DELETE' }),
      invalidatesTags: (_result, _error, { studentId }) => [{ type: 'Guardians', id: studentId }, 'Users'],
    }),
  }),
})

export const {
  useClassStudentsQuery,
  useResetStudentPinMutation,
  useCreateParentLinkCodeMutation,
  useGuardiansQuery,
  useUnlinkGuardianMutation,
  useSetStudentActiveMutation,
} = schoolApi
