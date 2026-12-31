"use client";

import { MIXED_QUESTIONS } from "@/lib/quiz-practice";
import { AppLink } from "@/lib/hash-router";
import { ChevronLeft, Shuffle, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { useProgress } from "@/components/progress/progress-provider";
import { ProgressRing } from "@/components/study/progress-ring";
import { lessonKey, lessonStats } from "@/lib/progress-logic";
import { cn } from "@/lib/utils";

export type CourseLesson = {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  homework: string;
  readMinutes: number;
  cards: number;
  questions: number;
};

export function CourseScreen({
  courseId,
  title,
  lecturer,
  institution,
  blurb,
  lessons,
}: {
  courseId: string;
  title: string;
  lecturer: string;
  institution: string;
  blurb: string;
  lessons: CourseLesson[];
}) {
  const { state } = useProgress();
  const mixed = state?.courses[courseId];
  const exam = state?.courses[`${courseId}:exam`];

  return (
    <div className="space-y-6">
      <header>
        <AppLink href="/" className="inline-flex items-center gap-1 text-sm font-medium text-primary">
          <ChevronLeft className="size-4 rotate-180" aria-hidden />
          כל הקורסים
        </AppLink>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-muted-foreground">
          {lecturer} · {institution}
        </p>
        <p className="mt-3 max-w-2xl text-pretty leading-relaxed">{blurb}</p>
      </header>

      <AppLink
        href={`/course/${courseId}/quiz`}
        className="flex items-center gap-4 rounded-3xl border bg-card p-5 shadow-soft transition hover:border-primary/30"
      >
        <span className="grid size-12 place-items-center rounded-2xl bg-accent text-primary">
          <Shuffle className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">מבחן מעורב</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {MIXED_QUESTIONS} שאלות מכל השיעורים, עם הסבר אחרי כל תשובה.
            {mixed ? ` השיא: ${mixed.bestScore}%.` : ""}
          </span>
        </span>
        <ProgressRing value={mixed ? mixed.bestScore : null} size={62} stroke={6} />
      </AppLink>

      <AppLink
        href={`/course/${courseId}/exam`}
        className="flex items-center gap-4 rounded-3xl bg-primary p-5 text-primary-foreground shadow-soft transition hover:bg-primary/90"
      >
        <span className="grid size-12 place-items-center rounded-2xl bg-primary-foreground/15">
          <Timer className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">סימולציית מבחן</span>
          <span className="mt-0.5 block text-sm text-primary-foreground/80">
            20 שאלות, שעתיים וחצי, 12 נכונות כדי לעבור.
            {exam ? ` השיא: ${exam.bestScore}.` : ""}
          </span>
        </span>
        <ProgressRing value={exam ? exam.bestScore : null} size={62} stroke={6} tone="onPrimary" />
      </AppLink>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">השיעורים</h2>
        {lessons.map((lesson) => {
          const stats = state ? lessonStats(state, lessonKey(courseId, lesson.id)) : null;
          return (
            <AppLink
              key={lesson.id}
              href={`/course/${courseId}/lesson/${lesson.id}`}
              className="flex items-center gap-4 rounded-3xl border bg-card p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-primary/30"
            >
              <ProgressRing value={stats && stats.attempts > 0 ? stats.bestScore : null} size={68} stroke={6} />
              <span className="min-w-0 flex-1">
                <span className="text-sm font-medium text-primary">{lesson.kicker}</span>
                <span className="mt-0.5 block text-xl font-bold">{lesson.title}</span>
                <span className="mt-1 block text-pretty text-sm text-muted-foreground">{lesson.summary}</span>
                <span className="mt-3 flex flex-wrap gap-2">
                  <Badge variant="secondary" className="h-auto min-h-5 max-w-full shrink whitespace-normal">{lesson.homework}</Badge>
                  <Badge variant="outline">{lesson.cards} כרטיסים</Badge>
                  <Badge variant="outline">{lesson.questions} סוגי שאלות</Badge>
                  <Badge variant="outline">{lesson.readMinutes} דק׳ קריאה</Badge>
                </span>
              </span>
            </AppLink>
          );
        })}
      </section>

      <AppLink href="/review" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
        חזרה על הטעויות
      </AppLink>
    </div>
  );
}
