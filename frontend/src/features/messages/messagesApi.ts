import { baseApi } from '@/shared/api/baseApi'

// Повідомлення батьків з вчителями та адміністрацією школи (docs/openapi.json, тег messages).
// Лише онлайн: без мережі показуємо кеш RTK Query, відправку вимикаємо.

export type ConversationKind = 'teacher' | 'admin'
export type AuthorRole = 'parent' | 'teacher' | 'admin'

export interface ChildRef {
  name: string
  class_name: string | null
}

export interface Message {
  id: string
  conversation_id: string
  author_id: string
  author_name: string
  author_role: AuthorRole
  is_mine: boolean
  body: string
  created_at: string
}

export interface Conversation {
  id: string
  kind: ConversationKind
  /** Для батьків — вчитель або школа (адміністрація), для персоналу — батьки */
  counterpart: {
    kind: 'teacher' | 'school' | 'parent'
    id: string
    name: string
  }
  children: ChildRef[]
  last_message: Message | null
  last_message_at: string
  unread_count: number
}

export interface Contacts {
  teachers: { teacher_id: string; name: string; children: ChildRef[] }[]
  schools: { school_id: string; name: string }[]
  parents: { parent_id: string; name: string; children: ChildRef[] }[]
}

/** Адресат: батьки пишуть вчителю чи школі, персонал — батькам. Рівно одне поле. */
export type Recipient = { teacher_id: string } | { school_id: string } | { parent_id: string }

export type SendMessage = Recipient & { id: string; body: string }

/** Скільки повідомлень розмови показуємо (найновіші). */
const PAGE = 100

export const messagesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    conversations: build.query<Conversation[], void>({
      query: () => '/conversations',
      providesTags: ['Conversations'],
    }),
    /** Повідомлення розмови від нових до старих */
    conversationMessages: build.query<Message[], string>({
      query: (conversationId) => `/conversations/${conversationId}/messages?limit=${PAGE}`,
    }),
    unread: build.query<{ conversations: number }, void>({
      query: () => '/messages/unread',
      providesTags: ['Unread'],
    }),
    contacts: build.query<Contacts, void>({
      query: () => '/messages/contacts',
    }),
    /** Ідемпотентно: повтор з тим самим id поверне те саме повідомлення */
    sendMessage: build.mutation<Message, SendMessage>({
      query: (body) => ({ url: '/messages', method: 'POST', body }),
      invalidatesTags: ['Conversations'],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled.catch(() => ({ data: null }))
        if (!data) return
        dispatch(
          messagesApi.util.updateQueryData('conversationMessages', data.conversation_id, (draft) => {
            if (!draft.some((m) => m.id === data.id)) draft.unshift(data)
          }),
        )
      },
    }),
    markRead: build.mutation<void, string>({
      query: (conversationId) => ({
        url: `/conversations/${conversationId}/read`,
        method: 'POST',
      }),
      invalidatesTags: ['Unread', 'Conversations'],
    }),
  }),
})

export const {
  useConversationsQuery,
  useConversationMessagesQuery,
  useUnreadQuery,
  useContactsQuery,
  useSendMessageMutation,
  useMarkReadMutation,
} = messagesApi
