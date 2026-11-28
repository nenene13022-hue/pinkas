"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { CircleAlert, PartyPopper } from "lucide-react";
import { useProgress } from "@/components/progress/progress-provider";
import { EmptyState } from "@/components/study/empty-state";
import { QuizRunner, type PlayQuestion } from "@/components/study/quiz-runner";
import { lessonKey, mistakeIds, type ProgressState } from "@/lib/progress-logic";
import type { Question } from "@/lib/schemas";

export type ReviewQuestion = Question & {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
};

function subscribe() {
  return () => {};
}

export function ReviewScreen({ bank }: { bank: ReviewQuestion[] }) {
  const { state } = useProgress();
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">חזרה על טעויות</h1>
        <p className="mt-2 text-muted-foreground">
          תשובה נכונה מוציאה את השאלה מהרשימה. הציון המלא של השיעור נשאר כמו שהיה.
        </p>
      </header>
      {isClient ? (
        <ReviewSession bank={bank} initial={state} />
      ) : (
        <p className="text-muted-foreground">אוסף את הטעויות…</p>
      )}
    </div>
  );
}

function ReviewSession({
  bank,
  initial,
}: {
  bank: ReviewQuestion[];
  initial: ProgressState;
}) {
  const { recordLoose } = useProgress();
  const [queue] = useState(() => {
    const ids = new Set(mistakeIds(initial));
    return bank.filter((question) => ids.has(question.id));
  });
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
        onComplete={(results) => {
          const groups = new Map<string, typeof results>();
          for (const result of results) {
            const source = queue.find((question) => question.id === result.id);
            if (!source) continue;
            const key = lessonKey(source.courseId, source.lessonId);
            const list = groups.get(key) ?? [];
            list.push(result);
            groups.set(key, list);
          }
          recordLoose([...groups.entries()].map(([key, list]) => ({ lessonKey: key, results: list })));
        }}
      />
    </div>
  );
}
