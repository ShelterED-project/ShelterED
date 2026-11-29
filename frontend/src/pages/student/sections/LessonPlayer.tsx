import { useState } from 'react'
import { Link } from 'react-router'
import iconArrowRight from '@/assets/register/icon-arrow-right.svg'
import iconBook from '@/assets/student/book.svg'
import iconArrowLeft from '@/assets/student/lesson-arrow-left.svg'
import iconVideo from '@/assets/student/lesson-video.svg'
import { useAppSelector } from '@/app/hooks'
import { PackCardContent } from '@/features/lessons/CardContent'
import { cardField, plainText } from '@/features/lessons/cardField'
import { completeModule } from '@/features/lessons/completeStep'
import LessonIntro from '@/features/lessons/LessonIntro'
import type { LessonStep } from '@/features/lessons/lessonSteps'
import TutorChat from '@/features/tutor/TutorChat'
import { useShelterLesson } from '@/features/lessons/useShelterLesson'
import { TaskFrame } from '@/pages/shelter/sections/TaskCard'
import type { FinishedTest } from '@/pages/shelter/sections/TaskCard'
import TestResults from '@/pages/shelter/sections/TestResults'
import TestReviewTask from '@/pages/shelter/sections/TestReviewTask'
import TestTask from '@/pages/shelter/sections/TestTask'
import { task } from '@/pages/shelter/content'
import { isAnswered } from '@/features/lessons/grading'
import QuestionInput from '@/features/lessons/QuestionInput'
import type { PackModule, PackTest } from '@/shared/db/packTypes'
import type { TestAnswers } from '@/shared/db/types'
import { lessonPage as texts, navRoutes } from '../content'

const buttonBase =
  'flex h-14 items-center justify-center gap-2 rounded-[10px] text-base leading-6 focus-visible:outline-none disabled:opacity-50'
const outlineButton = `${buttonBase} border border-line-strong px-6 font-semibold text-parchment hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent/40`
const primaryButton = `${buttonBase} bg-accent px-7 font-bold text-oil focus-visible:ring-2 focus-visible:ring-parchment/60`

/** Що буде далі: наступна картка модуля, а на останній — наступний крок уроку. */
function NextPreview({ meta, title, video }: { meta: string; title: string; video: boolean }) {
  return (
    <div className="flex items-center gap-4 rounded-[18px] border border-line bg-surface p-4">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-surface-2">
        <img src={video ? iconVideo : iconBook} alt="" width={video ? 24 : 20} height={video ? 24 : 20} />
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="text-xs leading-4 text-dim">{meta}</p>
        <p className="truncate text-[15px] leading-[22.5px] font-semibold text-parchment">{title}</p>
      </div>
    </div>
  )
}

function ModulePlayer({
  userId,
  lessonId,
  module,
  number,
  nextStep,
  intro,
  onExit,
}: {
  userId: string
  lessonId: string
  module: PackModule
  /** Номер модуля в уроці, з 1 */
  number: number
  nextStep: LessonStep | null
  /** Вступ вчителя до уроку над першою карткою; порожній, коли урок уже почато */
  intro: string
  /** Повторний перегляд: на останній картці просто виходимо, прогрес не пишемо */
  onExit?: () => void
}) {
  const cards = [...module.cards].sort((a, b) => a.position - b.position)
  const [index, setIndex] = useState(0)
  const [saving, setSaving] = useState(false)

  const card = cards[index]
  const isLast = index >= cards.length - 1
  const nextCard = cards[index + 1]

  const advance = async () => {
    if (!isLast) {
      setIndex(index + 1)
      return
    }
    if (onExit) {
      onExit()
      return
    }
    // Модуль пройдено: подія module_progress і локальний прогрес в одній транзакції.
    setSaving(true)
    try {
      await completeModule(userId, lessonId, module.id)
    } finally {
      setSaving(false)
    }
  }

  const kind = card ? (texts.kinds[card.kind] ?? card.kind) : ''

  return (
    <>
      {cards.length > 0 && (
        <div className="flex items-center gap-4">
          <p className="text-sm leading-5 font-semibold whitespace-nowrap text-parchment">
            {texts.progress(number, index + 1, cards.length)}
          </p>
          <div aria-hidden="true" className="flex flex-1 gap-1.5">
            {cards.map((c, i) => (
              <span
                key={c.id}
                className={`h-1.5 flex-1 rounded-full ${i < index ? 'bg-accent' : i === index ? 'bg-accent/50' : 'bg-line-soft'}`}
              />
            ))}
          </div>
          <p className="hidden text-xs leading-4 whitespace-nowrap text-dim md:block">{texts.minutes(module.duration_min)}</p>
        </div>
      )}

      <article
        id="task"
        aria-labelledby="task-title"
        className="flex flex-col rounded-3xl border border-line bg-surface p-5 md:px-8 md:pt-9 md:pb-8"
      >
        {card && (
          <p className="text-xs leading-4 font-semibold tracking-[0.96px] text-accent uppercase">
            {texts.cardEyebrow(index + 1, kind)}
          </p>
        )}
        <h2
          id="task-title"
          className="mt-2.5 font-heading text-2xl leading-[30px] tracking-[-0.24px] text-parchment md:text-[32px] md:leading-10 md:tracking-[-0.32px]"
        >
          {module.title}
        </h2>
        {index === 0 && intro && (
          <div className="mt-4 max-w-[680px]">
            <LessonIntro text={intro} />
          </div>
        )}
        {card && (
          <div className="mt-4 max-w-[680px]">
            <PackCardContent key={card.id} card={card} />
          </div>
        )}
      </article>

      {onExit && (
        <p role="status" className="text-sm text-muted">
          {texts.reviewNote}
        </p>
      )}

      <TutorChat lessonId={lessonId} moduleId={module.id} cardId={card?.id} />

      {nextCard ? (
        <NextPreview
          meta={texts.nextCard(index + 2)}
          // У картки немає заголовка: підпис медіа або початок тексту (обрізається в один рядок).
          title={cardField(nextCard, 'caption') || plainText(cardField(nextCard, 'text')) || (texts.kinds[nextCard.kind] ?? nextCard.kind)}
          video={nextCard.kind === 'video'}
        />
      ) : (
        nextStep && <NextPreview meta={texts.nextStep} title={nextStep.title} video={false} />
      )}

      {/* На телефоні «Далі» над «Назад»: головна дія ближче до вмісту. */}
      <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-between">
        {index > 0 ? (
          <button type="button" onClick={() => setIndex(index - 1)} className={outlineButton}>
            <img src={iconArrowLeft} alt="" width={20} height={20} />
            {texts.back}
          </button>
        ) : (
          <Link to={navRoutes.lessons ?? '/student/lessons'} className={outlineButton}>
            <img src={iconArrowLeft} alt="" width={20} height={20} />
            {texts.back}
          </Link>
        )}
        <button type="button" onClick={() => void advance()} disabled={saving} className={primaryButton}>
          {onExit && isLast ? texts.reviewDone : texts.next}
          <img src={iconArrowRight} alt="" width={20} height={20} />
        </button>
      </div>
    </>
  )
}

/** Повторний перегляд тесту: питання без збереження, подію test_attempt не створюємо. */
function ReviewTest({ test, onExit }: { test: PackTest; onExit: () => void }) {
  const questions = [...test.questions].sort((a, b) => a.position - b.position)
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<TestAnswers>({})
  const [done, setDone] = useState(false)

  // Тренувальний тест (з ключем) показує розбір; оцінюваний ключа не має, тож просто виходимо.
  const hasKey = test.questions.every((q) => q.answer_key != null)
  if (done && hasKey) return <TestReviewTask test={test} answers={answers} onContinue={onExit} />

  const question = questions[index]
  if (!question) return <TaskFrame title={test.title} />
  const answered = isAnswered(question, answers[question.id])
  const isLast = index >= questions.length - 1

  const next = () => {
    if (!answered) return
    if (!isLast) setIndex(index + 1)
    else if (hasKey) setDone(true)
    else onExit()
  }

  return (
    <TaskFrame meta={task.testMeta(index + 1, questions.length)} title={question.prompt}>
      <QuestionInput
        key={question.id}
        question={question}
        answer={answers[question.id]}
        onChange={(value) => setAnswers({ ...answers, [question.id]: value })}
        onSubmit={next}
      />
      <p role="status" className="text-sm text-muted">
        {texts.reviewNote}
      </p>
      <div className="flex flex-col-reverse gap-3 pt-[9px] md:flex-row md:justify-end">
        {index > 0 ? (
          <button type="button" onClick={() => setIndex(index - 1)} className={outlineButton}>
            {task.back}
          </button>
        ) : (
          <button type="button" onClick={onExit} className={outlineButton}>
            {texts.reviewDone}
          </button>
        )}
        <button type="button" onClick={next} disabled={!answered} className={primaryButton}>
          {isLast ? texts.reviewDone : task.next}
        </button>
      </div>
    </TaskFrame>
  )
}

/** Головна колонка уроку: поточний модуль картками або тест; після всіх кроків — результати. */
export default function LessonPlayer() {
  const { lesson, steps, currentStep, records, reviewStep, closeReview } = useShelterLesson()
  const userId = useAppSelector((s) => s.auth.session?.user.id)
  const [finished, setFinished] = useState<FinishedTest | null>(null)

  if (!lesson || !userId) return <TaskFrame title={task.empty} />
  if (finished && finished.lessonId === lesson.lesson.id) {
    return <TestReviewTask test={finished.test} answers={finished.answers} onContinue={() => setFinished(null)} />
  }
  if (reviewStep) {
    if (reviewStep.kind === 'test') {
      return <ReviewTest key={reviewStep.id} test={reviewStep.test} onExit={closeReview} />
    }
    const moduleSteps = steps.filter((step) => step.kind === 'module')
    return (
      <ModulePlayer
        key={reviewStep.id}
        userId={userId}
        lessonId={lesson.lesson.id}
        module={reviewStep.module}
        number={moduleSteps.indexOf(reviewStep) + 1}
        nextStep={null}
        intro=""
        onExit={closeReview}
      />
    )
  }
  if (!currentStep) {
    return (
      <TaskFrame title={task.allDone}>
        <TestResults steps={steps} records={records} />
      </TaskFrame>
    )
  }
  const lessonId = lesson.lesson.id
  if (currentStep.kind === 'test') {
    const { test } = currentStep
    return (
      <TestTask
        key={currentStep.id}
        userId={userId}
        lessonId={lessonId}
        test={test}
        onFinished={(answers) => setFinished({ lessonId, test, answers })}
      />
    )
  }

  const moduleSteps = steps.filter((step) => step.kind === 'module')
  const nextStep = steps[steps.indexOf(currentStep) + 1] ?? null
  // key: новий модуль починається з першої картки.
  return (
    <ModulePlayer
      key={currentStep.id}
      userId={userId}
      lessonId={lesson.lesson.id}
      module={currentStep.module}
      number={moduleSteps.indexOf(currentStep) + 1}
      nextStep={nextStep}
      // Вступ вчителя — лише поки урок не почато.
      intro={steps.some((step) => step.done) ? '' : lesson.lesson.shelter_part}
    />
  )
}
