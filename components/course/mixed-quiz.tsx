"use client";

import { AppLink } from "@/lib/hash-router";
import { ChevronRight } from "lucide-react";
import { useProgress } from "@/components/progress/progress-provider";
import { QuizRunner } from "@/components/study/quiz-runner";
import { MIXED_QUESTIONS } from "@/lib/quiz-practice";
import { groupByLesson, lessonKey } from "@/lib/progress-logic";

export function MixedQuiz({
  courseId,
  courseTitle,
  lessons,
}: {
  courseId: string;
  courseTitle: string;
  lessons: { id: string }[];
}) {
  const { recordMixed, recordLoose } = useProgress();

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
          {MIXED_QUESTIONS} שאלות מכל השיעורים, בסגנון החוברת ועם מספרים חדשים בכל פעם. הציון נשמר בנפרד.
        </p>
      </header>
      <QuizRunner
        quizId={`${courseId}/mixed`}
        practice={{ lessonIds: lessons.map((lesson) => lesson.id), total: MIXED_QUESTIONS }}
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
