"use client";

import { AppLink } from "@/lib/hash-router";
import { ArrowLeft, BookOpen, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useProgress } from "@/components/progress/progress-provider";
import { ProgressRing } from "@/components/study/progress-ring";
import { TodayCard } from "@/components/home/today-card";
import { lessonKey, lessonStats } from "@/lib/progress-logic";
import type { UpcomingCourse } from "@/lib/schemas";

export type HomeLesson = {
  id: string;
  title: string;
  kicker: string;
  summary: string;
  homework: string;
};

export type HomeCourse = {
  id: string;
  title: string;
  institution: string;
  lecturer: string;
  blurb: string;
  lessons: HomeLesson[];
};

function courseAverage(course: HomeCourse, state: NonNullable<ReturnType<typeof useProgress>["state"]>) {
  const attempted = course.lessons
    .map((lesson) => lessonStats(state, lessonKey(course.id, lesson.id)))
    .filter((stats) => stats.attempts > 0);
  if (attempted.length === 0) return null;
  const total = attempted.reduce((sum, stats) => sum + (stats.bestScore ?? 0), 0);
  return Math.round(total / attempted.length);
}

export function HomeScreen({
  courses,
  upcoming,
}: {
  courses: HomeCourse[];
  upcoming: UpcomingCourse[];
}) {
  const { state } = useProgress();
  const current = courses[0];
  const resume = current?.lessons[0];
  let resumeLesson = resume;
  if (current && state) {
    const records = current.lessons.map((lesson) => ({
      lesson,
      record: state.lessons[lessonKey(current.id, lesson.id)],
    }));
    const unfinished = records.find((item) => (item.record?.attempts ?? 0) === 0);
    const latest = [...records].sort((a, b) =>
      (b.record?.lastCompletedAt ?? "").localeCompare(a.record?.lastCompletedAt ?? ""),
    )[0];
    resumeLesson = unfinished?.lesson ?? latest?.lesson ?? resume;
  }
  const resumeScore =
    current && resumeLesson && state
      ? lessonStats(state, lessonKey(current.id, resumeLesson.id)).bestScore
      : null;

  return (
    <div className="space-y-8">
      <header className="animate-rise">
        <p className="text-sm font-semibold text-primary">מסלול סוכן ביטוח רב-תחומי</p>
        <h1 className="mt-1 text-4xl font-bold tracking-tight">פנקס</h1>
        <p className="mt-2 max-w-xl text-pretty text-muted-foreground">
          סיכום, כרטיסיות ותרגול לכל קורס בסמסטר. עכשיו על השולחן: כלכלה אצל עדי שרון.
        </p>
      </header>

      {current && resumeLesson ? (
        <AppLink
          href={`/course/${current.id}/lesson/${resumeLesson.id}`}
          className="animate-rise flex items-center gap-4 rounded-3xl bg-primary p-5 text-primary-foreground shadow-soft transition hover:bg-primary/90"
        >
          <ProgressRing value={resumeScore} tone="onPrimary" caption={resumeScore === null ? "חדש" : "שיא"} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-primary-foreground/80">ממשיכים מכאן</p>
            <p className="truncate text-xl font-bold">{resumeLesson.title}</p>
            <p className="mt-1 text-sm text-primary-foreground/80">{resumeLesson.kicker}</p>
          </div>
          <ArrowLeft className="size-5 shrink-0" aria-hidden />
        </AppLink>
      ) : null}

      <TodayCard />

      <section className="space-y-3">
        <h2 className="text-lg font-bold">הקורסים</h2>
        {courses.map((course) => {
          const average = courseAverage(course, state);
          return (
            <AppLink
              key={course.id}
              href={`/course/${course.id}`}
              className="block rounded-3xl border bg-card p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-primary/30"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 place-items-center rounded-2xl bg-accent text-primary">
                    <BookOpen className="size-5" aria-hidden />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-bold">{course.title}</h3>
                      <Badge>פעיל</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {course.lecturer} · {course.institution}
                    </p>
                  </div>
                </div>
                <ProgressRing value={average} size={64} stroke={6} />
              </div>
              <p className="mt-4 text-pretty leading-relaxed">{course.blurb}</p>
              <ul className="mt-4 space-y-2">
                {course.lessons.map((lesson) => (
                  <li key={lesson.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      <span className="text-muted-foreground">{lesson.kicker}</span>
                      <span className="mx-2 text-border">·</span>
                      {lesson.title}
                    </span>
                    <span className="max-w-[45%] text-end text-pretty text-muted-foreground">{lesson.homework}</span>
                  </li>
                ))}
              </ul>
            </AppLink>
          );
        })}

        {upcoming.map((course) => (
          <div key={course.id} className="rounded-3xl border border-dashed bg-card/60 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-muted text-muted-foreground">
                  <Lock className="size-5" aria-hidden />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-bold">{course.title}</h3>
                    <Badge variant="outline">בקרוב</Badge>
                  </div>
                  <p className="mt-2 text-pretty text-muted-foreground">{course.blurb}</p>
                </div>
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
