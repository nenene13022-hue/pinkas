"use client";

import { BackupCard } from "@/components/progress/backup-card";
import { ExamHistoryChart } from "@/components/progress/exam-history-chart";
import { SlipsCard } from "@/components/progress/slips-card";

import { AppLink } from "@/lib/hash-router";
import { useState } from "react";
import { CalendarDays, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProgress } from "@/components/progress/progress-provider";
import { EmptyState } from "@/components/study/empty-state";
import { ProgressRing } from "@/components/study/progress-ring";
import { lessonKey, lessonStats, weakTopics, type TopicRef } from "@/lib/progress-logic";

export type DashLesson = {
  id: string;
  title: string;
  kicker: string;
};

export type DashCourse = {
  id: string;
  title: string;
  lessons: DashLesson[];
};

export function Dashboard({
  courses,
  questions,
  cards,
}: {
  courses: DashCourse[];
  questions: TopicRef[];
  cards: TopicRef[];
}) {
  const { state, reset } = useProgress();
  const [confirming, setConfirming] = useState(false);

  const lessonRows = courses.flatMap((course) =>
    course.lessons.map((lesson) => ({
      course,
      lesson,
      stats: lessonStats(state, lessonKey(course.id, lesson.id)),
    })),
  );
  const attempted = lessonRows.filter((row) => row.stats.attempts > 0);
  const average = attempted.length
    ? Math.round(attempted.reduce((sum, row) => sum + (row.stats.bestScore ?? 0), 0) / attempted.length)
    : null;
  const topics = weakTopics(state, questions, cards);
  const knownCards = Object.values(state.cards).filter((card) => card.known).length;
  const seenCards = Object.keys(state.cards).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">ההתקדמות</h1>
        <p className="mt-2 text-muted-foreground">הציונים, ימי הלימוד והנושאים שכדאי לחזק. הכול נשמר במכשיר.</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-[180px_1fr]">
        <div className="flex flex-col items-center justify-center rounded-3xl border bg-card p-6 shadow-soft">
          <ProgressRing value={average} size={132} stroke={10} caption="ממוצע" />
          <p className="mt-3 text-center text-sm text-muted-foreground">
            {attempted.length === 0
              ? "אחרי תרגול מלא הטבעת תתמלא"
              : `${attempted.length} מתוך ${lessonRows.length} שיעורים תורגלו`}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat icon={<CalendarDays className="size-5" />} label="ימי לימוד" value={String(state.studyDays.length)} />
          <Stat
            icon={<Sparkles className="size-5" />}
            label="כרטיסים שידעת"
            value={`${knownCards}/${seenCards || cards.length}`}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">לפי שיעור</h2>
        {lessonRows.map(({ course, lesson, stats }) => (
          <AppLink
            key={lesson.id}
            href={`/course/${course.id}/lesson/${lesson.id}`}
            className="flex items-center gap-4 rounded-3xl border bg-card p-4 shadow-soft"
          >
            <ProgressRing value={stats.attempts > 0 ? stats.bestScore : null} size={64} stroke={6} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-muted-foreground">
                {course.title} · {lesson.kicker}
              </span>
              <span className="block text-lg font-bold">{lesson.title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                {stats.attempts > 0
                  ? `ניסיונות ${stats.attempts} · אחרון ${stats.lastScore}% · שיא ${stats.bestScore}%`
                  : "עוד אין ציון מלא"}
                {stats.missed > 1 ? ` · ${stats.missed} טעויות פתוחות` : stats.missed === 1 ? " · טעות פתוחה אחת" : ""}
              </span>
            </span>
          </AppLink>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-lg font-bold">נושאים לחזק</h2>
          {topics.length > 0 ? (
            <AppLink href="/review" className="text-sm font-medium text-primary">
              לתרגל את הטעויות
            </AppLink>
          ) : null}
        </div>
        {topics.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="אין עדיין נקודות חולשה"
            body="אחרי תרגול או כרטיס שסימנתם «עוד לא», הנושאים יופיעו כאן לפי מספר הפספוסים."
          />
        ) : (
          <ul className="space-y-2">
            {topics.map((topic) => (
              <li key={topic.topic} className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3">
                <span>
                  <span className="block font-semibold">{topic.topic}</span>
                  <span className="text-sm text-muted-foreground">{topic.lessonTitle}</span>
                </span>
                <span className="rounded-full bg-destructive/10 px-3 py-1 text-sm font-bold text-destructive">
                  {topic.count}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">סימולציות מבחן</h2>
        <ExamHistoryChart empty="עוד לא נעשתה סימולציית מבחן. אחרי הראשונה יופיע כאן גרף הציונים." />
      </section>

      <SlipsCard />

      <BackupCard />

      <div className="pt-2">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-4">
            <p className="me-auto text-sm">למחוק את כל ההתקדמות במכשיר הזה? הציונים, הכרטיסים, הטעויות ומבחן פתוח יימחקו.</p>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                reset();
                setConfirming(false);
              }}
            >
              מחיקה
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
              ביטול
            </Button>
          </div>
        ) : (
          <Button type="button" variant="ghost" className="text-muted-foreground" onClick={() => setConfirming(true)}>
            <Trash2 />
            איפוס התקדמות
          </Button>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-3xl border bg-card p-5 shadow-soft">
      <div className="text-primary">{icon}</div>
      <p className="mt-3 text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
