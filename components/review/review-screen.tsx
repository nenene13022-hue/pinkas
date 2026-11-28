"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { CircleAlert, PartyPopper } from "lucide-react";
import { useProgress } from "@/components/progress/progress-provider";
import { EmptyState } from "@/components/study/empty-state";
import { QuizRunner, type PlayQuestion } from "@/components/study/quiz-runner";
import { groupByLesson, lessonKey, mistakeIds, type ProgressState } from "@/lib/progress-logic";
import { reviewQueue, type ReviewItem, type ReviewLesson } from "@/lib/review-queue";
import { mulberry32, randomSeed } from "@/lib/rng";

export type ReviewQuestion = ReviewItem;

function subscribe() {
  return () => {};
}

export function ReviewScreen({ bank, lessons }: { bank: ReviewQuestion[]; lessons: ReviewLesson[] }) {
  const { state } = useProgress();
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">חזרה על טעויות</h1>
        <p className="mt-2 text-muted-foreground">
          תשובה נכונה מוציאה את השאלה מהרשימה. שאלות חישוב חוזרות עם מספרים חדשים. הציון המלא של השיעור נשאר כמו שהיה.
        </p>
      </header>
      {isClient ? (
        <ReviewSession bank={bank} lessons={lessons} initial={state} />
      ) : (
        <p className="text-muted-foreground">אוסף את הטעויות…</p>
      )}
    </div>
  );
}

function ReviewSession({
  bank,
  lessons,
  initial,
}: {
  bank: ReviewQuestion[];
  lessons: ReviewLesson[];
  initial: ProgressState;
}) {
  const { recordLoose } = useProgress();
  const [queue] = useState(() =>
    reviewQueue(bank, mistakeIds(initial), lessons, mulberry32(randomSeed())),
  );
  const save = (results: { id: string; correct: boolean; selectedIndex: number }[]) => {
    recordLoose(
      groupByLesson(results, (result) => {
        const source = queue.find((question) => question.id === result.id);
        return source ? lessonKey(source.courseId, source.lessonId) : null;
      }),
    );
  };
  const play = useMemo<PlayQuestion[]>(() => queue.map((question) => ({ ...question })), [queue]);

  if (queue.length === 0) {
    return (
      <EmptyState
        icon={PartyPopper}
        title="אין טעויות פתוחות"
        body="כשתפספסו שאלה בתרגול, בשיעור או במבחן המעורב, היא תחכה כאן עד שתענו עליה נכון."
      />
    );
  }

  return (
    <div className="space-y-4">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-destructive">
        <CircleAlert className="size-4" aria-hidden />
        {queue.length} שאלות פתוחות
      </p>
      <QuizRunner
        quizId={queue.map((question) => question.id).join(",")}
        questions={play}
        onComplete={save}
        onPartial={save}
      />
    </div>
  );
}
