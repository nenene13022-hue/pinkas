"use client";

import { AppLink } from "@/lib/hash-router";
import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import { useProgress } from "@/components/progress/progress-provider";
import { QuizRunner, type PlayQuestion } from "@/components/study/quiz-runner";
import { groupByLesson, lessonKey } from "@/lib/progress-logic";
import type { Question } from "@/lib/schemas";

export function MixedQuiz({
  courseId,
  courseTitle,
  lessons,
}: {
  courseId: string;
  courseTitle: string;
  lessons: { id: string; questions: Question[] }[];
}) {
  const { recordMixed, recordLoose } = useProgress();
  const questions = useMemo<PlayQuestion[]>(
    () =>
      lessons.flatMap((lesson) =>
        lesson.questions.map((question) => ({ ...question, lessonId: lesson.id })),
      ),
    [lessons],
  );

  return (
    <div className="space-y-5">
      <header>
        <AppLink
          href={`/course/${courseId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary"
        >
          <ChevronRight className="size-4" aria-hidden />
          {courseTitle}
        </AppLink>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">מבחן מעורב</h1>
        <p className="mt-2 text-muted-foreground">
          12 שאלות בהגרלה חדשה: מושגים מכל השיעורים, וחישובים עם מספרים חדשים. הציון נשמר בנפרד.
        </p>
      </header>
      <QuizRunner
        quizId={`${courseId}/mixed`}
        practice={{ bankPerLesson: 3, generatedCount: 6 }}
        questions={questions}
        onComplete={(results) => {
          const correct = results.filter((result) => result.correct).length;
          recordMixed(
            courseId,
            groupByLesson(results, (result) => lessonKey(courseId, result.lessonId)),
            correct,
            results.length,
          );
        }}
        onPartial={(results) =>
          recordLoose(groupByLesson(results, (result) => lessonKey(courseId, result.lessonId)))
        }
      />
    </div>
  );
}
