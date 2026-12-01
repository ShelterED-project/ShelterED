import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import mole from "@/assets/landing/mole.svg";
import { useAppSelector } from "@/app/hooks";
import { db } from "@/shared/db/db";
import { generateId } from "@/shared/lib/uuid";
import Markdown from "@/shared/ui/Markdown";
import { tutor as t } from "./content";
import { photoToBase64 } from "./image";
import { useAskTutorMutation } from "./tutorApi";
import type {
  TutorAction,
  TutorAskBody,
  TutorError,
  TutorReply,
  TutorTask,
} from "./tutorApi";

interface Line {
  id: string;
  role: "you" | "tutor";
  text: string;
  /** Службова відповідь (помилка, результат): без Markdown-розмітки репетитора */
  note?: boolean;
}

interface Props {
  /** Без уроку й модуля — окремий чат: вільні питання, контекст бере сервер (клас учня). */
  lessonId?: string;
  moduleId?: string;
  cardId?: string;
  /** Чат на окремій сторінці замість кнопки й вікна поверх уроку */
  page?: boolean;
}

/** Ключ розмови окремого чату (не привʼязаний до модуля) */
const FREE_CHAT = "free";

const bigButton =
  "flex min-h-14 items-center justify-center rounded-[10px] px-5 text-base font-semibold focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:opacity-50";
const outline = `${bigButton} border border-line-strong text-parchment hover:bg-surface-2`;
/** Кріт Мамай — обличчя репетитора: аватарка біля його реплік */
function MoleAvatar({ size = 32 }: { size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full border border-line bg-surface-2"
      style={{ width: size, height: size }}
    >
      <img
        src={mole}
        alt=""
        width={size * 0.75}
        height={size * 0.75}
        className="drop-shadow-[0_0_6px_rgba(242,178,92,0.35)]"
      />
    </span>
  );
}

const primary = `${bigButton} bg-accent font-bold text-oil focus-visible:ring-parchment/60`;

/** Один чат на учня й модуль: id розмови живе в sessionStorage, текст чату лише в памʼяті.
 * Ключ містить id учня, щоб на спільному пристрої інший учень не взяв чужу розмову. */
function conversationKey(userId: string | undefined, moduleId: string) {
  return `tutor-conv:${userId ?? "anon"}:${moduleId}`;
}

function conversationFor(
  userId: string | undefined,
  moduleId: string,
  renew = false,
): string {
  const key = conversationKey(userId, moduleId);
  try {
    const saved = renew ? null : sessionStorage.getItem(key);
    if (saved) return saved;
    const fresh = generateId();
    sessionStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return generateId();
  }
}

/** Мережі немає або ШІ тимчасово недоступний: показуємо пояснення з Рюкзака. */
function isUnavailable(error: TutorError | null): boolean {
  return (
    error === null ||
    error.status === "FETCH_ERROR" ||
    error.status === "TIMEOUT_ERROR" ||
    error.status === "TIMEOUT" ||
    error.status === 503
  );
}

/** Пояснення модуля з Рюкзака (пакет на пристрої). */
function useCachedExplanation(
  lessonId: string | undefined,
  moduleId: string | undefined,
): string | null {
  return (
    useLiveQuery(async () => {
      if (!lessonId) return null;
      const packs = await db.packs.toArray();
      let lessonLevel: string | null = null;
      for (const pack of packs) {
        for (const e of pack.explanations ?? []) {
          if (e.lesson_id !== lessonId) continue;
          if (e.module_id === moduleId) return e.text;
          if (e.module_id === null) lessonLevel = e.text;
        }
      }
      return lessonLevel;
    }, [lessonId, moduleId]) ?? null
  );
}

export default function TutorChat({
  lessonId,
  moduleId,
  cardId,
  page = false,
}: Props) {
  const chatKey = moduleId ?? FREE_CHAT;
  const [open, setOpen] = useState(page);
  const [lines, setLines] = useState<Line[]>([]);
  const [task, setTask] = useState<TutorTask | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [safety, setSafety] = useState(false);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<TutorAskBody | null>(null);
  const [waitLeft, setWaitLeft] = useState(0);
  const userId = useAppSelector((s) => s.auth.session?.user.id);
  const [conversationId, setConversationId] = useState(() =>
    conversationFor(userId, chatKey),
  );
  const [ask] = useAskTutorMutation();
  const cached = useCachedExplanation(lessonId, moduleId);
  const endRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const locked = busy || waitLeft > 0;

  useEffect(() => {
    if (waitLeft <= 0) return;
    const id = setTimeout(() => setWaitLeft((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [waitLeft]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lines, busy, open]);

  useEffect(() => {
    if (!open || page) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, page]);

  const push = (line: Omit<Line, "id">) =>
    setLines((prev) => [...prev, { ...line, id: generateId() }]);

  const apply = (reply: TutorReply) => {
    push({ role: "tutor", text: reply.reply });
    setSuggestions(reply.suggestions);
    if (reply.intent === "safety") {
      setSafety(true);
      setTask(null);
      return;
    }
    setSafety(false);
    if (reply.check_result) {
      push({
        role: "tutor",
        text: reply.check_result.correct ? t.correct : t.wrong,
        note: true,
      });
      if (reply.check_result.correct) setTask(null);
    } else if (reply.task) {
      setTask(reply.task);
      setAnswer("");
    }
  };

  const fallback = (error: TutorError | null) => {
    if (error?.status === 429) {
      // Лише живий відлік під чатом: окрема репліка з числом секунд застигала б.
      setWaitLeft(error.retryAfter ?? 10);
      return;
    }
    if (error?.code === "INVALID_IMAGE") {
      push({ role: "tutor", text: t.photoFailed, note: true });
      return;
    }
    if (!isUnavailable(error)) {
      // Інша помилка (403/404/422/502): повтор нічого не дасть.
      push({ role: "tutor", text: t.unavailable, note: true });
      return;
    }
    // Мережі немає або ШІ недоступний: пояснення з Рюкзака, без лякаючих помилок.
    if (cached) {
      push({ role: "tutor", text: `**${t.cachedLabel}**\n\n${cached}` });
    } else {
      push({ role: "tutor", text: t.unavailable, note: true });
    }
  };

  const send = async (body: TutorAskBody, shown?: string, renewed = false) => {
    if (locked) return;
    if (shown && !renewed) push({ role: "you", text: shown });
    setBusy(true);
    setFailed(null);
    setSuggestions([]);
    try {
      if (!navigator.onLine)
        throw {
          status: "FETCH_ERROR",
          code: null,
          retryAfter: null,
        } satisfies TutorError;
      apply(await ask(body).unwrap());
    } catch (e) {
      const error = (
        e && typeof e === "object" && "status" in e ? e : null
      ) as TutorError | null;
      if (error?.status === 404 && !renewed) {
        // Розмову не знайдено (id чужий або застарів): нова розмова й один повтор.
        const fresh = conversationFor(userId, chatKey, true);
        setConversationId(fresh);
        setBusy(false);
        await send({ ...body, conversation_id: fresh }, shown, true);
        return;
      }
      if (isUnavailable(error)) setFailed(body);
      fallback(error);
    } finally {
      setBusy(false);
    }
  };

  const base = (
    action: TutorAction | undefined,
    extra: Partial<TutorAskBody> = {},
  ): TutorAskBody => ({
    request_id: generateId(),
    conversation_id: conversationId,
    action,
    lesson_id: lessonId,
    module_id: moduleId,
    card_id: cardId,
    ...extra,
  });

  const sendAnswer = (text: string) => {
    const message = text.trim();
    if (!message) return;
    setAnswer("");
    void send(base("check", { message }), message);
  };

  /** «Інше питання»: сервер тримає відкриту задачу в розмові й повертав би її в наступній
   * відповіді, тож починаємо нову розмову. Переписка на екрані лишається. */
  const otherQuestion = () => {
    setTask(null);
    setSuggestions([]);
    setFailed(null);
    setConversationId(conversationFor(userId, chatKey, true));
  };

  /** Вільне питання: режим (пояснити, задача) вибирає AI за текстом. */
  const sendQuestion = (text: string) => {
    const message = text.trim();
    if (!message) return;
    setAnswer("");
    void send(base(undefined, { message }), message);
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const image = await photoToBase64(file);
      void send(base("check", { image_base64: image }), t.photoSent);
    } catch {
      push({ role: "tutor", text: t.photoFailed, note: true });
    }
  };

  const options = task?.options ?? [];

  const panel = (
    <div
      role={page ? undefined : "dialog"}
      aria-modal={page ? undefined : true}
      aria-label={t.title}
      onClick={(e) => e.stopPropagation()}
      className={
        page
          ? "flex h-full min-h-0 w-full flex-col rounded-3xl border border-line bg-surface"
          : "flex max-h-[90dvh] w-full flex-col rounded-t-3xl border border-line bg-surface md:h-full md:max-h-none md:max-w-[440px] md:rounded-none"
      }
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <MoleAvatar size={44} />
          <div className="min-w-0">
            <h2 className="font-heading text-xl leading-6 text-parchment">
              {t.name}
            </h2>
            <p className="truncate text-xs leading-4 text-dim">
              {busy ? t.digging : t.role}
            </p>
          </div>
        </div>
        {!page && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            className={`${outline} min-h-12`}
          >
            {t.close}
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        {/* Вітання Мамая — рукописом, як кріт на інших сторінках */}
        <div className="flex items-end gap-3">
          <img
            src={mole}
            alt=""
            width={64}
            height={64}
            className="size-16 shrink-0 drop-shadow-[0_0_14px_rgba(242,178,92,0.35)]"
          />
          <p className="flex-1 rounded-[18px] rounded-bl-[4px] border border-line bg-surface-2 px-4 py-3 font-mole text-[22px] leading-[26px] text-parchment">
            {page ? t.helloFree : t.hello}
          </p>
        </div>
        {page && lines.length === 0 && (
          <div className="flex flex-wrap gap-2 pl-[76px]">
            {t.examples.map((q) => (
              <button
                key={q}
                type="button"
                disabled={locked}
                onClick={() => sendQuestion(q)}
                className="min-h-11 rounded-full border border-line-strong px-4 text-left text-sm text-parchment hover:bg-surface-2 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        {lines.map((line) =>
          line.role === "you" ? (
            <div
              key={line.id}
              className="ml-10 self-end rounded-2xl rounded-br-[4px] bg-accent-soft px-4 py-3 text-base text-parchment"
            >
              {line.text}
            </div>
          ) : (
            <div key={line.id} className="mr-4 flex items-end gap-2">
              <MoleAvatar />
              <div
                className={`min-w-0 flex-1 rounded-2xl rounded-bl-[4px] bg-surface-2 px-4 py-3 text-base leading-6 ${line.note ? "text-muted" : "text-parchment"}`}
              >
                {line.note ? line.text : <Markdown text={line.text} />}
              </div>
            </div>
          ),
        )}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-dim">
            <MoleAvatar />
            {t.thinking}
          </div>
        )}
        {waitLeft > 0 && (
          <p className="text-sm text-dim">{t.tooMany(waitLeft)}</p>
        )}

        {task && !safety && (
          <div className="rounded-2xl border border-accent/40 p-4">
            <p className="text-xs font-semibold tracking-wide text-accent uppercase">
              {t.taskLabel}
            </p>
            <p className="mt-1 text-base leading-6 text-parchment">
              {task.question}
            </p>
          </div>
        )}

        {safety && (
          <>
            <p className="rounded-2xl bg-surface-2 px-4 py-3 text-base leading-6 text-muted">
              {t.safety}
            </p>
            <button
              type="button"
              className={outline}
              onClick={() => setSafety(false)}
            >
              {page ? t.continueChat : t.continueLesson}
            </button>
          </>
        )}

        {failed && !busy && waitLeft === 0 && (
          <button
            type="button"
            className={outline}
            onClick={() => void send(failed)}
          >
            {t.retry}
          </button>
        )}
        <div ref={endRef} />
      </div>

      {!safety && (
        <div className="flex max-h-[55dvh] shrink-0 flex-col gap-3 overflow-y-auto border-t border-line px-5 py-4">
          {/* «Поясни інакше» й «Дай задачу» мають сенс лише з модулем уроку */}
          {moduleId && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={locked}
                onClick={() => void send(base("explain"))}
                className={outline}
              >
                {t.explain}
              </button>
              <button
                type="button"
                disabled={locked}
                onClick={() => void send(base("practice"))}
                className={outline}
              >
                {t.practice}
              </button>
            </div>
          )}
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={locked}
                  onClick={() => void send(base(undefined, { message: s }), s)}
                  className="min-h-11 rounded-full border border-line-strong px-4 text-sm text-parchment hover:bg-surface-2 disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {task && (
            <>
              {options.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {options.map((o) => (
                    <button
                      key={o}
                      type="button"
                      disabled={locked}
                      onClick={() => sendAnswer(o)}
                      className={outline}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendAnswer(answer);
                  }}
                >
                  <input
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    aria-label={t.answerLabel}
                    placeholder={t.answerPlaceholder}
                    maxLength={2000}
                    className="h-14 min-w-0 flex-1 rounded-[10px] border border-line-strong bg-oil px-4 text-base text-parchment placeholder:text-dim focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={locked || answer.trim() === ""}
                    className={primary}
                  >
                    {t.check}
                  </button>
                </form>
              )}
              <input
                ref={photoRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  void onPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div
                className={page ? "grid grid-cols-2 gap-3" : "flex flex-col"}
              >
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => photoRef.current?.click()}
                  className={outline}
                >
                  <span aria-hidden="true" className="mr-2">
                    📷
                  </span>
                  {page ? t.photoSent : t.photo}
                </button>
                {page && (
                  <button
                    type="button"
                    disabled={locked}
                    onClick={otherQuestion}
                    className={outline}
                  >
                    {t.otherQuestion}
                  </button>
                )}
              </div>
            </>
          )}

          {page && !task && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(answer);
              }}
            >
              <input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                aria-label={t.askLabel}
                placeholder={t.askPlaceholder}
                maxLength={2000}
                className="h-14 min-w-0 flex-1 rounded-[10px] border border-line-strong bg-oil px-4 text-base text-parchment placeholder:text-dim focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
              />
              <button
                type="submit"
                disabled={locked || answer.trim() === ""}
                className={primary}
              >
                {t.ask}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );

  if (page) return panel;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${outline} w-full gap-2`}
      >
        <img src={mole} alt="" width={28} height={28} className="size-7" />
        {t.open}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-oil/70 md:justify-end"
          onClick={() => setOpen(false)}
        >
          {panel}
        </div>
      )}
    </>
  );
}
