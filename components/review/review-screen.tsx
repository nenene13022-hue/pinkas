"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { CircleAlert, PartyPopper } from "lucide-react";
import { useProgress } from "@/components/progress/progress-provider";
import { EmptyState } from "@/components/study/empty-state";
import { QuizRunner, type PlayQuestion } from "@/components/study/quiz-runner";
import { groupByLesson, lessonKey, mistakeIds, type ProgressState } from "@/lib/progress-logic";
import { reviewQueue, type ReviewLesson } from "@/lib/review-queue";
import { mulberry32, randomSeed } from "@/lib/rng";


function subscribe() {
  return () => {};
}

export function ReviewScreen({ lessons }: { lessons: ReviewLesson[] }) {
  const { state } = useProgress();
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">חזרה על טעויות</h1>
        <p className="mt-2 text-muted-foreground">
          כל שאלה שטעיתם בה חוזרת באותו סוג, עם מספרים חדשים. תשובה נכונה מוציאה אותה מהרשימה. הציון המלא של השיעור נשאר כמו שהיה.
        </p>
      </header>
      {isClient ? (
        <ReviewSession lessons={lessons} initial={state} />
      ) : (
        <p className="text-muted-foreground">אוסף את הטעויות…</p>
      )}
    </div>
  );
}

function ReviewSession({
  lessons,
  initial,
}: {
  lessons: ReviewLesson[];
  initial: ProgressState;
}) {
  const { recordLoose, state } = useProgress();
  const draw = (from: ProgressState) => reviewQueue(mistakeIds(from), lessons, mulberry32(randomSeed()));
  const [queue, setQueue] = useState(() => draw(initial));
  const [round, setRound] = useState(0);
  // The list on screen stays fixed during a round; the count follows what is still open.
  const stillOpen = new Set(mistakeIds(state));
  const openCount = queue.filter((question) => stillOpen.has(question.id)).length;
  const again = () => {
    setQueue(draw(state));
    setRound((value) => value + 1);
  };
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
      <p className={`inline-flex items-center gap-2 text-sm font-semibold ${openCount === 0 ? "text-primary" : "text-destructive"}`}>
        <CircleAlert className="size-4" aria-hidden />
        {openCount === 0 ? "אין טעויות פתוחות" : openCount === 1 ? "שאלה פתוחה אחת" : `${openCount} שאלות פתוחות`}
      </p>
      <QuizRunner
        quizId={`${round}:${queue.map((question) => question.id).join(",")}`}
        questions={play}
        onComplete={save}
        onPartial={save}
        onRetry={again}
      />
    </div>
  );
}
