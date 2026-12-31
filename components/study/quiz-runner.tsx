"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ProgressRing } from "@/components/study/progress-ring";
import { looksLikeFormula } from "@/lib/formula";
import { markAnswered, markShown, parseSeen, SEEN_KEY, type SeenState } from "@/lib/quiz-history";
import { buildPracticeSession } from "@/lib/quiz-practice";
import { shuffleChoices, type SessionQuestion } from "@/lib/quiz-session";
import { recordSlip, slipFor, slipText } from "@/lib/slips";
import { isolateMath } from "@/components/study/isolate";
import { ReportBoard } from "@/components/study/report-board";
import { mulberry32, randomSeed, shuffleWith } from "@/lib/rng";
import { cn } from "@/lib/utils";

const letters = ["א", "ב", "ג", "ד", "ה"];
const formulaRun = /[A-Za-z][A-Za-z0-9\s,.=+\-−×/()]{4,}/;

export function MixedText({ text, block = false }: { text: string; block?: boolean }) {
  // A numbered list of deals or claims: one per line, the numeral on the right.
  if (text.includes("\n")) {
    return (
      <>
        {text.split("\n").map((line, index) => {
          const item = /^(IV|I{1,3})\. (.*)$/.exec(line);
          return (
            <span key={index} className={cn("block", index > 0 && "mt-1.5")}>
              {item ? (
                <>
                  <bdi>{item[1]}</bdi>. {isolate(item[2])}
                </>
              ) : (
                isolate(line)
              )}
            </span>
          );
        })}
      </>
    );
  }
  const match = block ? formulaRun.exec(text) : null;
  if (match && match.index !== undefined && match[0].trim().length > 12) {
    const before = text.slice(0, match.index).trim();
    // A full stop stays: it separates the equation from the sentence below it.
    const equation = match[0].trim().replace(/[,;:]+$/, "");
    const after = text
      .slice(match.index + match[0].length)
      .replace(/^[.\s]+/, "")
      .trim();
    return (
      <>
        {before ? <span className="block">{before}</span> : null}
        <span
          dir="ltr"
          className="my-3 block rounded-2xl bg-background/70 px-3 py-2 text-center text-[1.05rem] font-semibold leading-relaxed"
        >
          {equation}
        </span>
        {after ? <span className="block">{isolate(after)}</span> : null}
      </>
    );
  }
  return <>{isolate(text)}</>;
}

/**
 * A worked solution, one sentence per line, right to left, with every equation
 * kept in order. A step number ("1.") stays on the line of its step.
 */
export function Explanation({ text, className }: { text: string; className?: string }) {
  const lines = text.split(/(?<=\.)(?<!(?:^|\.\s)\d\.)\s+(?=\S)/).filter(Boolean);
  return (
    <div className={cn("space-y-1", className)}>
      {lines.map((line, index) => (
        <p key={index}>{isolateMath(line)}</p>
      ))}
    </div>
  );
}

/** Long data questions read as text, not as a headline. */
export function promptSize(prompt: string) {
  return prompt.length > 120 ? "text-lg font-semibold leading-relaxed" : "text-xl font-bold leading-snug";
}

function isolate(text: string) {
  const parts = text.split(/([A-Za-z][A-Za-z0-9.%≈\s=+×\-−/,()]*)/g).filter((part) => part !== "");
  return parts.map((part, index) => {
    if (!/[A-Za-z]/.test(part)) return <span key={index}>{part}</span>;
    // What closes the Hebrew around the equation (a comma, a space, an outer bracket) stays with the Hebrew.
    let end = part.replace(/[\s,.(]+$/, "").length;
    const count = (sign: string) => part.slice(0, end).split(sign).length - 1;
    while (part[end - 1] === ")" && count(")") > count("(")) end = part.slice(0, end - 1).trimEnd().length;
    return (
      <span key={index}>
        <bdi dir="ltr">{part.slice(0, end)}</bdi>
        {part.slice(end)}
      </span>
    );
  });
}

export type PlayQuestion = SessionQuestion;

type Result = {
  id: string;
  lessonId: string;
  correct: boolean;
  selectedIndex: number;
};

function tone(score: number) {
  if (score === 100) return "נקי. אפשר להמשיך הלאה.";
  if (score >= 80) return "שליטה טובה. שווה עוד מבט על מה שפספסת.";
  if (score >= 60) return "בכיוון. הטעויות כבר שמורות לחזרה.";
  return "זה בדיוק השלב ללמוד. הסיכום פתוח, והטעויות מחכות.";
}

function clientOnly() {
  return true;
}

function serverOnly() {
  return false;
}

function subscribeToNothing() {
  return () => {};
}

export type PracticeDraw = {
  lessonIds: string[];
  perLesson?: number;
  /** A total for the whole set, shared between the lessons, instead of perLesson. */
  total?: number;
};

function readSeen(): SeenState {
  try {
    return parseSeen(localStorage.getItem(SEEN_KEY));
  } catch {
    return parseSeen(null);
  }
}

function writeSeen(state: SeenState) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(state));
  } catch {
    // The session still runs if the browser refuses storage.
  }
}

export function QuizRunner({
  quizId,
  questions,
  practice,
  onComplete,
  onPartial,
  onRetry,
}: {
  quizId: string;
  questions?: PlayQuestion[];
  practice?: PracticeDraw;
  onComplete: (results: Result[]) => void;
  /** Answers given before leaving a quiz unfinished. They count for review, not for the score. */
  onPartial?: (results: Result[]) => void;
  /** Replaces "practice again" with a fresh draw from the caller, for lists that change as you answer. */
  onRetry?: () => void;
}) {
  const [round, setRound] = useState(0);
  const isClient = useSyncExternalStore(subscribeToNothing, clientOnly, serverOnly);
  if (!isClient) {
    return <p className="text-muted-foreground">מכין את השאלות…</p>;
  }
  return (
    <QuizAttempt
      key={`${quizId}:${round}`}
      questions={questions}
      practice={practice}
      onComplete={onComplete}
      onPartial={onPartial}
      onRetry={() => (onRetry ? onRetry() : setRound((value) => value + 1))}
    />
  );
}

function QuizAttempt({
  questions,
  practice,
  onComplete,
  onPartial,
  onRetry,
}: {
  questions?: PlayQuestion[];
  practice?: PracticeDraw;
  onComplete: (results: Result[]) => void;
  onPartial?: (results: Result[]) => void;
  onRetry: () => void;
}) {
  const seenRef = useRef<SeenState | null>(null);
  const [deck] = useState(() => {
    const rng = mulberry32(randomSeed());
    if (practice) {
      return buildPracticeSession({
        lessonIds: practice.lessonIds,
        seen: readSeen().items,
        rng,
        perLesson: practice.perLesson,
        total: practice.total,
      });
    }
    return shuffleWith(questions ?? [], rng).map((question) => shuffleChoices(question, rng));
  });
  const saved = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const explainRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [results, setResults] = useState<Result[]>([]);

  const resultsRef = useRef<Result[]>([]);
  const flushed = useRef(0);
  const partialRef = useRef(onPartial);
  useEffect(() => {
    partialRef.current = onPartial;
  }, [onPartial]);

  useEffect(() => {
    const flush = () => {
      if (saved.current) return;
      const pending = resultsRef.current.slice(flushed.current);
      if (pending.length === 0) return;
      flushed.current = resultsRef.current.length;
      partialRef.current?.(pending);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const total = deck.length;
  const question = deck[index];
  const finished = index >= total;
  const locked = selected !== null;

  useEffect(() => {
    if (!question) return;
    const next = markShown(seenRef.current ?? readSeen(), question.id, new Date().toISOString());
    seenRef.current = next;
    writeSeen(next);
  }, [question]);

  useEffect(() => {
    if (selected === null) return;
    explainRef.current?.scrollIntoView({ block: "end" });
  }, [selected, index]);

  function choose(choice: number) {
    if (!question || locked) return;
    setSelected(choice);
    const correct = choice === question.answer;
    const nextSeen = markAnswered(seenRef.current ?? readSeen(), question.id, correct, new Date().toISOString());
    seenRef.current = nextSeen;
    writeSeen(nextSeen);
    recordSlip(slipFor(question, choice));
    const result = { id: question.id, lessonId: question.lessonId, correct, selectedIndex: choice };
    resultsRef.current = [...resultsRef.current, result];
    setResults(resultsRef.current);
  }

  function next() {
    if (index + 1 >= total) {
      if (!saved.current) {
        saved.current = true;
        onComplete(results);
      }
    }
    setSelected(null);
    setIndex((current) => current + 1);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  if (finished) {
    const correct = results.filter((result) => result.correct).length;
    const score = total ? Math.round((correct / total) * 100) : 0;
    const missed = results.filter((result) => !result.correct);
    return (
      <div className="animate-rise space-y-5">
        <div className="flex flex-col items-center rounded-3xl border bg-card px-6 py-8 text-center shadow-soft">
          <ProgressRing value={score} size={128} stroke={10} />
          <h2 className="mt-4 text-2xl font-bold" tabIndex={-1} ref={headingRef}>
            {correct} תשובות נכונות מתוך {total}
          </h2>
          <p className="mt-2 max-w-sm text-muted-foreground">{tone(score)}</p>
          <Button type="button" className="mt-6 h-12 px-5 text-base" onClick={onRetry}>
            <RotateCcw />
            תרגול נוסף
          </Button>
        </div>
        {missed.length > 0 ? (
          <div className="rounded-3xl border bg-card p-5 shadow-soft">
            <h3 className="font-bold">מה לדייק</h3>
            <ul className="mt-3 space-y-3">
              {missed.map((miss) => {
                const item = deck.find((entry) => entry.id === miss.id);
                if (!item) return null;
                return (
                  <li key={miss.id} className="rounded-2xl bg-muted/70 p-3 text-sm">
                    <p className="font-medium">{item.prompt}</p>
                    <p className="mt-1 text-success">התשובה: {isolateMath(item.choices[item.answer])}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }

  const correctChoice = question.answer;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          שאלה {index + 1} מתוך {total}
        </span>
        <span className="flex items-center gap-2">
          {question.calc ? <Badge variant="secondary">חישוב</Badge> : null}
          {question.topic}
        </span>
      </div>
      <Progress value={(index / total) * 100} aria-label="התקדמות במבחן" className="w-full" />

      <div className={cn("rounded-3xl border bg-card p-5 shadow-soft", locked && selected !== correctChoice && "animate-shake")}>
        <h2 ref={headingRef} tabIndex={-1} className={cn(promptSize(question.prompt), "tracking-tight outline-none")}>
          <MixedText text={question.prompt} block />
        </h2>
        <div className="mt-4 grid gap-2.5" role="group" aria-label="תשובות">
          {question.choices.map((choice, choiceIndex) => {
            const isCorrect = choiceIndex === correctChoice;
            const isSelected = choiceIndex === selected;
            const formula = looksLikeFormula(choice);
            return (
              <button
                key={choice}
                type="button"
                onClick={() => choose(choiceIndex)}
                aria-pressed={isSelected}
                className={cn(
                  "flex min-h-14 items-center gap-3 rounded-2xl border bg-background px-3 py-3 text-start transition-colors",
                  "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  !locked && "hover:border-primary/40 hover:bg-accent",
                  locked && isCorrect && "border-success bg-success/10",
                  locked && isSelected && !isCorrect && "border-destructive bg-destructive/10",
                  locked && !isCorrect && !isSelected && "opacity-60",
                  locked && "pointer-events-none",
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full border text-sm font-bold",
                    locked && isCorrect && "border-success bg-success text-white",
                    locked && isSelected && !isCorrect && "border-destructive bg-destructive text-white",
                  )}
                  aria-hidden
                >
                  {locked && isCorrect ? <Check className="size-4" /> : null}
                  {locked && isSelected && !isCorrect ? <X className="size-4" /> : null}
                  {!(locked && (isCorrect || isSelected)) ? letters[choiceIndex] : null}
                </span>
                <span dir={formula ? "ltr" : undefined} className={cn("text-base", formula && "text-left")}>
                  {isolateMath(choice)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {locked ? (
        <div ref={explainRef} className="animate-rise scroll-mb-28 rounded-3xl border bg-formula p-5" role="status">
          <p className="font-bold">{selected === correctChoice ? "נכון" : "לא הפעם"}</p>
          {selected !== correctChoice && slipText(slipFor(question, selected)) ? (
            <p className="mt-1 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{isolateMath(slipText(slipFor(question, selected)) ?? "")}</p>
          ) : null}
          <Explanation text={question.explanation} className="mt-1 leading-relaxed" />
          {question.reports ? (
            <div className="mt-3">
              <ReportBoard key={question.id + index} board={question.reports} />
            </div>
          ) : null}
          <Button type="button" className="mt-4 h-12 w-full text-base" onClick={next}>
            {index + 1 === total ? "לסיום" : "השאלה הבאה"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
