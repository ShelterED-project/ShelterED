import type { DeletionReason, DeletionStatus } from './privacyApi'

export const reasonLabels: Record<DeletionReason, string> = {
  left_school: 'Дитина перейшла в іншу школу',
  consent_withdrawn: 'Відкликаю згоду на обробку даних',
  duplicate_account: 'Зайвий або чужий акаунт',
  other: 'Інша причина',
}

export const statusLabels: Record<DeletionStatus, string> = {
  pending: 'чекає рішення школи',
  confirmed: 'дані видалено',
  rejected: 'відхилено школою',
}

export const deletion = {
  parentTitle: 'Видалення даних дитини',
  parentText:
    'Школа видалить акаунт дитини й усе повʼязане: відповіді, прогрес, перекличку, «Як ти зараз?». Це безповоротно.',
  child: 'Дитина',
  reason: 'Причина',
  reasonPlaceholder: 'Оберіть причину',
  reasonRequired: 'Оберіть причину',
  submit: 'Запросити видалення',
  submitting: 'Надсилаємо…',
  confirm: (name: string) =>
    `Попросити школу видалити всі дані ${name}? Після рішення школи їх не можна буде відновити.`,
  sent: 'Запит надіслано. Рішення ухвалює адміністрація школи.',
  history: 'Запити',
  request: (name: string, date: string) => `${name} · ${date}`,
  deletedStudent: 'Учень (дані видалено)',
  byRole: { parent: 'від батьків', admin: 'від школи' },
  // Адміністрація
  adminTitle: 'Запити на видалення даних',
  adminText: 'Підтвердження безповоротно видаляє акаунт учня й усі його дані.',
  adminEmpty: 'Нових запитів немає.',
  approve: 'Видалити дані',
  reject: 'Відхилити',
  confirmApprove: (name: string) => `Безповоротно видалити всі дані ${name}?`,
  confirmReject: (name: string) => `Відхилити запит на видалення даних ${name}?`,
  adminRequest: 'Видалити дані',
  adminRequestConfirm: (name: string) =>
    `Створити запит на видалення даних ${name}? Видалення потрібно буде підтвердити в «Користувачі → Запити на видалення».`,
  adminRequested: 'Запит створено: підтвердіть його в «Користувачі».',
}
