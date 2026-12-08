import { baseApi } from '@/shared/api/baseApi'
import { generateId } from '@/shared/lib/uuid'

// Видалення даних учня (B15.5): створюють батьки дитини або адміністрація її школи,
// виконує або відхиляє адміністрація. Дія потребує мережі: це не подія навчання.

export type DeletionReason = 'left_school' | 'consent_withdrawn' | 'duplicate_account' | 'other'
export type DeletionStatus = 'pending' | 'confirmed' | 'rejected'

export interface DeletionRequest {
  id: string
  /** null після видалення даних учня */
  student_id: string | null
  /** Імʼя та прізвище, доки учень існує */
  student_name: string | null
  status: DeletionStatus
  reason: DeletionReason | null
  requested_by_role: 'parent' | 'admin'
  created_at: string
  decided_at: string | null
}

export const privacyApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    deletionRequests: build.query<DeletionRequest[], DeletionStatus | undefined>({
      query: (status) => ({ url: '/deletion-requests', params: status ? { status } : {} }),
      providesTags: ['Deletion'],
    }),
    // id створює клієнт: повтор того самого запиту не створить другий.
    requestDeletion: build.mutation<DeletionRequest, { studentId: string; reason: DeletionReason }>({
      query: ({ studentId, reason }) => ({
        url: `/students/${studentId}/deletion-requests`,
        method: 'POST',
        body: { id: generateId(), reason },
      }),
      invalidatesTags: ['Deletion'],
    }),
    // Безповоротно: учень зникає з класів і списків.
    confirmDeletion: build.mutation<DeletionRequest, string>({
      query: (id) => ({ url: `/deletion-requests/${id}/confirm`, method: 'POST' }),
      invalidatesTags: ['Deletion', 'Users', 'Classes', 'Children', 'Guardians'],
    }),
    rejectDeletion: build.mutation<DeletionRequest, string>({
      query: (id) => ({ url: `/deletion-requests/${id}/reject`, method: 'POST' }),
      invalidatesTags: ['Deletion'],
    }),
  }),
})

export const {
  useDeletionRequestsQuery,
  useRequestDeletionMutation,
  useConfirmDeletionMutation,
  useRejectDeletionMutation,
} = privacyApi
