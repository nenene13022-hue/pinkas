"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, ChevronRight, Clock, Flag, RotateCcw, X } from "lucide-react";
import { AppLink } from "@/lib/hash-router";
import { Button } from "@/components/ui/button";
import { useProgress } from "@/components/progress/progress-provider";
import { ProgressRing } from "@/components/study/progress-ring";
import { Explanation, MixedText, promptSize } from "@/components/study/quiz-runner";
import { looksLikeFormula } from "@/lib/formula";
import { groupByLesson, lessonKey } from "@/lib/progress-logic";
import { markAnswered, parseSeen, SEEN_KEY } from "@/lib/quiz-history";
import { mulberry32, randomSeed } from "@/lib/rng";
import type { SessionQuestion } from "@/lib/quiz-session";
import { buildExam, drawExam, EXAM, examFingerprint, examPassed, type ExamSlot } from "@/lib/study-plan";
import { addAttempt, EXAM_HISTORY_KEY, parseHistory } from "@/lib/exam-history";
import { recordSlip, slipFor, slipText } from "@/lib/slips";
import { isolateMath } from "@/components/study/isolate";
import { ReportBoard } from "@/components/study/report-board";
import { ExamHistoryChart } from "@/components/progress/exam-history-chart";
import { cn } from "@/lib/utils";

const letters = ["א", "ב", "ג", "ד", "ה"];

type ExamState = {
  startedAt: number;
  /** Null for an exam saved whole by an earlier version of the site. */
  slots: ExamSlot[] | null;
  deck: SessionQuestion[];
  answers: (number | null)[];
  flags: boolean[];
  current: number;
  submittedAt: number | null;
};

type Loaded = { exam: ExamState | null; changed?: boolean };

const storageKey = (courseId: string) => `pinkas-exam-v1-${courseId}`;
const endOf = (exam: ExamState) => exam.startedAt + EXAM.minutes * 60_000;

function load(courseId: string): Loaded {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey(courseId)) ?? "null");
    if (!data) return { exam: null };
    if (data.version === 1 && Array.isArray(data.deck) && data.deck.length > 0) return { exam: { ...data, slots: null } };
    if (data.version !== 2 || !Array.isArray(data.slots) || data.slots.length === 0) return { exam: null };
    const deck = drawExam(data.slots);
    // After a site update the same seeds may give other questions, and the saved answers would not fit them.
    if (!deck || examFingerprint(deck) !== data.print) return { exam: null, changed: data.submittedAt === null };
    return { exam: { ...data, deck } };
  } catch {
    return { exam: null };
  }
}

/** Saves the answers, flags and times; the questions are drawn again from their seeds. False when saving failed. */
function store(courseId: string, state: ExamState | null) {
  try {
    if (!state) {
      localStorage.removeItem(storageKey(courseId));
      return true;
    }
    const { startedAt, slots, deck, answers, flags, current, submittedAt } = state;
    const rest = { startedAt, answers, flags, current, submittedAt };
    const data = slots ? { version: 2, slots, print: examFingerprint(deck), ...rest } : { version: 1, deck, ...rest };
    localStorage.setItem(storageKey(courseId), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function clock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const subscribeNothing = () => () => {};

export function ExamSimulation({
  courseId,
  courseTitle,
  lessonIds,
}: {
  courseId: string;
  courseTitle: string;
  lessonIds: string[];
}) {
  const isClient = useSyncExternalStore(subscribeNothing, () => true, () => false);
  return (
    <div className="space-y-5">
      <header>
        <AppLink href={`/course/${courseId}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary">
          <ChevronRight className="size-4" aria-hidden />
          {courseTitle}
        </AppLink>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">סימולציית מבחן</h1>
      </header>
      {isClient ? (
        <ExamBody courseId={courseId} lessonIds={lessonIds} />
      ) : (
        <p className="text-muted-foreground">טוען…</p>
      )}
    </div>
  );
}

function ExamBody({ courseId, lessonIds }: { courseId: string; lessonIds: string[] }) {
  const { recordMixed, state: progress } = useProgress();
  const [loaded] = useState(() => load(courseId));
  const [exam, setExam] = useState<ExamState | null>(loaded.exam);
  const [now, setNow] = useState(() => Date.now());
  const [saveFailed, setSaveFailed] = useState(false);
  // Results show right after handing in. Coming back later opens the start screen, with a way to them.
  const [showResults, setShowResults] = useState(false);
  // Time ran out while the exam was closed: ask, instead of handing in by itself.
  const [lapsed, setLapsed] = useState(() => loaded.exam !== null && loaded.exam.submittedAt === null && Date.now() >= endOf(loaded.exam));
  const [confirming, setConfirming] = useState(false);
  const record = progress.courses[`${courseId}:exam`];

  const update = useCallback(
    (next: ExamState | null) => {
      setExam(next);
      setSaveFailed(!store(courseId, next));
    },
    [courseId],
  );

  function start() {
    const rng = mulberry32(randomSeed());
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(SEEN_KEY);
    } catch {
      // Without history the draw is simply unordered.
    }
    const slots = buildExam(lessonIds, parseSeen(raw).items, rng);
    const deck = drawExam(slots);
    if (!deck) return;
    const startedAt = Date.now();
    setNow(startedAt);
    setConfirming(false);
    setLapsed(false);
    setShowResults(false);
    update({
      startedAt,
      slots,
      deck,
      answers: deck.map(() => null),
      flags: deck.map(() => false),
      current: 0,
      submittedAt: null,
    });
  }

  const endsAt = exam ? endOf(exam) : 0;
  const running = exam !== null && exam.submittedAt === null;

  const submit = useCallback(
    (state: ExamState, at: number) => {
      if (state.submittedAt !== null) return;
      const results = state.deck.map((question, index) => ({
        id: question.id,
        lessonId: question.lessonId,
        correct: state.answers[index] === question.answer,
        selectedIndex: state.answers[index] ?? -1,
      }));
      const correct = results.filter((result) => result.correct).length;
      // Unanswered questions count as wrong in the score, and go to review like any mistake.
      recordMixed(
        `${courseId}:exam`,
        groupByLesson(results, (result) => lessonKey(courseId, result.lessonId)),
        correct,
        results.length,
      );
      try {
        let seen = parseSeen(localStorage.getItem(SEEN_KEY));
        const stamp = new Date(at).toISOString();
        for (const result of results) seen = markAnswered(seen, result.id, result.correct, stamp);
        localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
        const end = Math.min(at, endOf(state));
        const history = addAttempt(parseHistory(localStorage.getItem(EXAM_HISTORY_KEY)), {
          at: new Date(end).toISOString(),
          correct,
          total: results.length,
          seconds: Math.round((end - state.startedAt) / 1000),
        });
        localStorage.setItem(EXAM_HISTORY_KEY, JSON.stringify(history));
        state.deck.forEach((question, index) => recordSlip(slipFor(question, state.answers[index])));
      } catch {
        // History only orders future practice.
      }
      update({ ...state, submittedAt: Math.min(at, endOf(state)) });
      setLapsed(false);
      setShowResults(true);
      window.scrollTo({ top: 0 });
    },
    [courseId, recordMixed, update],
  );

  const examRef = useRef(exam);
  useEffect(() => {
    examRef.current = exam;
  }, [exam]);

  useEffect(() => {
    if (!running || lapsed) return;
    // Ticks the clock, and hands the exam in when time runs out.
    const tick = () => {
      const at = Date.now();
      const current = examRef.current;
      if (current && current.submittedAt === null && at >= endOf(current)) {
        // A phone that slept through the end counts as being away.
        if (at - endOf(current) > 5 * 60_000) setLapsed(true);
        else submit(current, at);
      } else {
        setNow(at);
      }
    };
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [running, lapsed, submit]);

  if (exam && running && lapsed) {
    const done = exam.answers.filter((answer) => answer !== null).length;
    return (
      <div className="rounded-3xl border bg-card p-5 shadow-soft">
        <h2 className="text-xl font-bold">הזמן נגמר כשהמבחן היה סגור</h2>
        <p className="mt-2 leading-relaxed text-muted-foreground">
          המבחן עוד לא הוגש. {done === 0 ? "לא נענתה אף שאלה." : `נענו ${done} מתוך ${exam.deck.length} שאלות.`} אפשר להגיש אותו כמו שהוא, או לוותר עליו בלי ציון.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button type="button" className="h-12 px-5 text-base" onClick={start}>
            <RotateCcw />
            מבחן חדש, בלי להגיש
          </Button>
          <Button type="button" variant="outline" className="h-12 px-5 text-base" onClick={() => submit(exam, Date.now())}>
            להגיש ולקבל ציון
          </Button>
        </div>
      </div>
    );
  }

  if (!exam || (!running && !showResults)) {
    return (
      <div className="space-y-4">
        {loaded.changed ? (
          <p role="status" className="rounded-2xl border bg-card px-4 py-3 text-sm">
            האתר התעדכן מאז שהתחלת את המבחן הקודם, ולכן אי אפשר להמשיך אותו. הוא לא נרשם כציון.
          </p>
        ) : null}
        {exam ? (
          <Button type="button" variant="outline" className="h-12 w-full text-base sm:w-auto sm:px-8" onClick={() => setShowResults(true)}>
            לתוצאות של המבחן האחרון
          </Button>
        ) : null}
        <div className="rounded-3xl border bg-card p-5 shadow-soft">
          <h2 className="text-xl font-bold">כמו ביום המבחן</h2>
          <ul className="mt-3 list-disc space-y-1.5 ps-5 leading-relaxed">
            <li>{EXAM.questions} שאלות אמריקאיות בסגנון החוברת, מכל השיעורים, עם מספרים חדשים בכל מבחן.</li>
            <li>שעתיים וחצי. בסוף הזמן המבחן מוגש לבד.</li>
            <li>אין הסברים באמצע. אפשר לדלג, לחזור ולשנות תשובה, ולסמן שאלה בדגל.</li>
            <li>עוברים עם {EXAM.passCorrect} תשובות נכונות מתוך {EXAM.questions}, כלומר ציון 60.</li>
            <li>בלי חומר פתוח ובלי דף נוסחאות. רק מחשבון.</li>
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">
            לכל שאלה 5 תשובות, כמו במבחן האמיתי. המבחן נשמר במכשיר, אז אפשר לסגור את הדפדפן ולחזור אליו. השעון ממשיך לרוץ.
          </p>
          <Button type="button" className="mt-5 h-12 w-full text-base sm:w-auto sm:px-8" onClick={start}>
            <Clock />
            להתחיל את המבחן
          </Button>
        </div>
        <ExamHistoryChart />
        {record ? (
          <p className="text-sm text-muted-foreground">
            ניסיונות קודמים: {record.attempts}. הציון האחרון {record.lastScore}, השיא {record.bestScore}.
          </p>
        ) : null}
      </div>
    );
  }

  if (!running) return <ExamResults exam={exam} onRestart={start} onClose={() => update(null)} />;

  const index = exam.current;
  const question = exam.deck[index];
  const chosen = exam.answers[index];
  const answered = exam.answers.filter((answer) => answer !== null).length;
  const left = endsAt - now;

  const go = (next: number) => {
    update({ ...exam, current: Math.max(0, Math.min(exam.deck.length - 1, next)) });
    setConfirming(false);
  };

  return (
    <div className="space-y-4">
      {saveFailed ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          הדפדפן לא הצליח לשמור את המבחן. אפשר להמשיך, אבל אם הדף ייסגר התשובות יאבדו.
        </p>
      ) : null}
      <div className="sticky top-14 z-20 -mx-4 flex items-center justify-between gap-3 border-b bg-background px-4 py-2 md:top-0 md:-mx-8 md:px-8">
        <span
          className={cn("inline-flex items-center gap-1.5 font-bold tabular-nums", left < 10 * 60_000 && "text-destructive")}
          aria-label="זמן שנותר"
          dir="ltr"
        >
          <Clock className="size-4" aria-hidden />
          {clock(left)}
        </span>
        <span className="text-sm text-muted-foreground">
          נענו {answered} מתוך {exam.deck.length}
        </span>
        <Button type="button" variant="outline" className="h-10" onClick={() => setConfirming(true)}>
          הגשה
        </Button>
      </div>

      {confirming ? (
        <div className="rounded-3xl border border-primary/40 bg-card p-5 shadow-soft" role="alertdialog" aria-label="אישור הגשה">
          <p className="font-bold">להגיש את המבחן?</p>
          <p className="mt-1 text-muted-foreground">
            {answered < exam.deck.length
              ? exam.deck.length - answered === 1
                ? "שאלה אחת בלי תשובה תיספר כטעות."
                : `${exam.deck.length - answered} שאלות בלי תשובה ייספרו כטעות.`
              : "ענית על כל השאלות."}
            {flagText(exam.flags.filter(Boolean).length)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" className="h-11" onClick={() => submit(exam, Date.now())}>
              כן, להגיש
            </Button>
            <Button type="button" variant="outline" className="h-11" onClick={() => setConfirming(false)}>
              לחזור למבחן
            </Button>
          </div>
        </div>
      ) : null}

      <nav aria-label="מעבר בין שאלות" className="grid grid-cols-10 gap-1.5">
        {exam.deck.map((item, i) => (
          <button
            key={item.id + i}
            type="button"
            onClick={() => go(i)}
            aria-current={i === index ? "step" : undefined}
            aria-label={`שאלה ${i + 1}${exam.answers[i] !== null ? ", נענתה" : ""}${exam.flags[i] ? ", מסומנת" : ""}`}
            className={cn(
              "relative grid h-10 place-items-center rounded-xl border text-sm font-semibold tabular-nums",
              "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              exam.answers[i] !== null ? "border-primary/40 bg-accent" : "bg-card",
              i === index && "ring-2 ring-primary",
            )}
          >
            {i + 1}
            {exam.flags[i] ? <span className="absolute -top-1 -end-1 size-2.5 rounded-full bg-destructive" aria-hidden /> : null}
          </button>
        ))}
      </nav>

      <div className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>
            שאלה {index + 1} מתוך {exam.deck.length}
          </span>
          <button
            type="button"
            onClick={() => update({ ...exam, flags: exam.flags.map((flag, i) => (i === index ? !flag : flag)) })}
            aria-pressed={exam.flags[index]}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2 font-medium",
              exam.flags[index] ? "text-destructive" : "text-muted-foreground",
            )}
          >
            <Flag className="size-4" aria-hidden />
            {exam.flags[index] ? "מסומנת" : "לסמן לחזרה"}
          </button>
        </div>
        <h2 className={cn("mt-2 tracking-tight", promptSize(question.prompt))}>
          <MixedText text={question.prompt} block />
        </h2>
        <div className="mt-4 grid gap-2.5" role="radiogroup" aria-label="תשובות">
          {question.choices.map((choice, choiceIndex) => {
            const selected = chosen === choiceIndex;
            const formula = looksLikeFormula(choice);
            return (
              <button
                key={choice}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() =>
                  update({ ...exam, answers: exam.answers.map((answer, i) => (i === index ? choiceIndex : answer)) })
                }
                className={cn(
                  "flex min-h-14 items-center gap-3 rounded-2xl border bg-background px-3 py-3 text-start transition-colors",
                  "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 hover:border-primary/40",
                  selected && "border-primary bg-accent",
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full border text-sm font-bold",
                    selected && "border-primary bg-primary text-primary-foreground",
                  )}
                  aria-hidden
                >
                  {letters[choiceIndex]}
                </span>
                <span dir={formula ? "ltr" : undefined} className={cn("text-base", formula && "text-left")}>
                  {isolateMath(choice)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" className="h-12 text-base" disabled={index === 0} onClick={() => go(index - 1)}>
          הקודמת
        </Button>
        {index + 1 < exam.deck.length ? (
          <Button type="button" className="h-12 text-base" onClick={() => go(index + 1)}>
            הבאה
          </Button>
        ) : (
          <Button type="button" className="h-12 text-base" onClick={() => setConfirming(true)}>
            לסיום והגשה
          </Button>
        )}
      </div>
    </div>
  );
}

function ExamResults({ exam, onRestart, onClose }: { exam: ExamState; onRestart: () => void; onClose: () => void }) {
  const [onlyWrong, setOnlyWrong] = useState(true);
  const rows = useMemo(
    () =>
      exam.deck.map((question, index) => ({
        question,
        index,
        chosen: exam.answers[index],
        correct: exam.answers[index] === question.answer,
      })),
    [exam],
  );
  const correct = rows.filter((row) => row.correct).length;
  const unanswered = rows.filter((row) => row.chosen === null).length;
  const score = Math.round((correct / rows.length) * 100);
  const passed = examPassed(correct);
  const used = (exam.submittedAt ?? exam.startedAt) - exam.startedAt;
  const shown = onlyWrong ? rows.filter((row) => !row.correct) : rows;
  const topRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => topRef.current?.focus(), []);

  return (
    <div className="animate-rise space-y-5">
      <div className="flex flex-col items-center rounded-3xl border bg-card px-6 py-8 text-center shadow-soft">
        <ProgressRing value={score} size={128} stroke={10} />
        <h2 ref={topRef} tabIndex={-1} className="mt-4 text-2xl font-bold outline-none">
          {passed ? "עברת" : "עוד לא"}: {correct} נכונות מתוך {rows.length}
        </h2>
        <p className="mt-2 max-w-sm text-muted-foreground">
          {passed
            ? `מעל הרף של ${EXAM.passCorrect}. ככה זה נראה ביום המבחן.`
            : `חסרות ${EXAM.passCorrect - correct} נכונות למעבר. הטעויות כבר מחכות בחזרה.`}
          {unanswered > 1 ? ` ${unanswered} שאלות נשארו בלי תשובה.` : unanswered === 1 ? " שאלה אחת נשארה בלי תשובה." : ""} זמן: {clock(used)}.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button type="button" className="h-12 px-5 text-base" onClick={onRestart}>
            <RotateCcw />
            מבחן חדש
          </Button>
          <Button type="button" variant="outline" className="h-12 px-5 text-base" onClick={onClose}>
            סגירה
          </Button>
        </div>
      </div>

      <div className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">בדיקת המבחן</h3>
          <Button type="button" variant="outline" className="h-10" onClick={() => setOnlyWrong((value) => !value)}>
            {onlyWrong ? "להציג את כל השאלות" : "רק טעויות"}
          </Button>
        </div>
        {shown.length === 0 ? <p className="mt-3 text-muted-foreground">אין טעויות. כל הכבוד.</p> : null}
        <ol className="mt-3 space-y-3">
          {shown.map(({ question, index, chosen, correct: ok }) => (
            <li key={question.id + index} className="rounded-2xl bg-muted/70 p-4">
              <p className="flex items-start gap-2 font-medium">
                {ok ? (
                  <Check className="mt-1 size-4 shrink-0 text-success" aria-label="נכון" />
                ) : (
                  <X className="mt-1 size-4 shrink-0 text-destructive" aria-label="שגוי" />
                )}
                <span>
                  {index + 1}. <MixedText text={question.prompt} />
                </span>
              </p>
              {!ok ? (
                <p className="mt-2 text-sm text-destructive">
                  התשובה שלך: {chosen === null ? "לא נענתה" : isolateMath(question.choices[chosen])}
                </p>
              ) : null}
              {!ok && chosen !== null && slipText(slipFor(question, chosen)) ? (
                <p className="mt-1 text-sm">{isolateMath(slipText(slipFor(question, chosen)) ?? "")}</p>
              ) : null}
              <p className="mt-1 text-sm text-success">התשובה הנכונה: {isolateMath(question.choices[question.answer])}</p>
              <Explanation text={question.explanation} className="mt-2 text-sm leading-relaxed" />
              {question.reports ? (
                <div className="mt-2">
                  <ReportBoard board={question.reports} />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function flagText(count: number) {
  if (count === 0) return "";
  return count === 1 ? " שאלה אחת מסומנת בדגל." : ` ${count} מסומנות בדגל.`;
}
