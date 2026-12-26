"use client";

import { useState, useSyncExternalStore } from "react";
import { CalendarDays, Flame, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProgress } from "@/components/progress/progress-provider";
import { activityOn, DAILY_GOAL, daysUntil, streak } from "@/lib/study-plan";
import { cn } from "@/lib/utils";

const EXAM_DATE_KEY = "pinkas-exam-date-v1";
const subscribeNothing = () => () => {};

function readExamDate() {
  try {
    return localStorage.getItem(EXAM_DATE_KEY) ?? "";
  } catch {
    return "";
  }
}

function Meter({ label, value, goal }: { label: string; value: number; goal: number }) {
  const pct = Math.min(100, Math.round((value / goal) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {Math.min(value, goal)}/{goal}
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={cn("h-full rounded-full", pct >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Today's goal, the study streak, and a countdown to the exam date the student sets. */
export function TodayCard() {
  const isClient = useSyncExternalStore(subscribeNothing, () => true, () => false);
  if (!isClient) return null;
  return <TodayBody />;
}

function TodayBody() {
  const { state } = useProgress();
  const [examDate, setExamDate] = useState(readExamDate);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(examDate);

  const today = activityOn(state);
  const days = streak(state.studyDays);
  const left = examDate ? daysUntil(examDate) : null;
  const goalMet = today.questions >= DAILY_GOAL.questions && today.cards >= DAILY_GOAL.cards;

  function save(value: string) {
    setExamDate(value);
    setEditing(false);
    try {
      if (value) localStorage.setItem(EXAM_DATE_KEY, value);
      else localStorage.removeItem(EXAM_DATE_KEY);
    } catch {
      // Kept for this visit only.
    }
  }

  return (
    <section className="animate-rise grid gap-3 sm:grid-cols-2" aria-label="היום">
      <div className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">{goalMet ? "היעד של היום הושג" : "היעד של היום"}</h2>
          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground" title="ימי לימוד ברצף">
            <Flame className={cn("size-4", days > 0 && "text-destructive")} aria-hidden />
            {days > 1 ? `${days} ימים ברצף` : days === 1 ? "יום אחד ברצף" : "בלי רצף עדיין"}
          </span>
        </div>
        <div className="mt-4 space-y-3">
          <Meter label="שאלות" value={today.questions} goal={DAILY_GOAL.questions} />
          <Meter label="כרטיסיות" value={today.cards} goal={DAILY_GOAL.cards} />
        </div>
      </div>

      <div className="rounded-3xl border bg-card p-5 shadow-soft">
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-1.5 font-bold">
            <CalendarDays className="size-4 text-primary" aria-hidden />
            המבחן
          </h2>
          {examDate && !editing ? (
            <button
              type="button"
              onClick={() => {
                setDraft(examDate);
                setEditing(true);
              }}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl px-2 text-sm text-muted-foreground"
            >
              <Pencil className="size-3.5" aria-hidden />
              שינוי
            </button>
          ) : null}
        </div>
        {examDate && !editing && left !== null ? (
          <>
            <p className="mt-3 text-4xl font-bold tabular-nums">
              {left > 0 ? left : left === 0 ? "היום" : "עבר"}
              {left > 0 ? <span className="ms-2 text-base font-medium text-muted-foreground">ימים</span> : null}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {new Date(`${examDate}T12:00:00`).toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" })}
              {left > 0 && left <= 14 ? ". זה הזמן לסימולציות מבחן." : ""}
            </p>
          </>
        ) : (
          <form
            className="mt-3 space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              save(draft);
            }}
          >
            <label htmlFor="exam-date" className="block text-sm text-muted-foreground">
              מתי המבחן? נספור לאחור.
            </label>
            <div className="flex gap-2">
              <input
                id="exam-date"
                type="date"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="h-11 min-w-0 flex-1 rounded-xl border bg-background px-3 text-base"
              />
              <Button type="submit" className="h-11 px-4" disabled={!draft}>
                שמירה
              </Button>
            </div>
            {editing ? (
              <button type="button" className="text-sm text-muted-foreground underline" onClick={() => save("")}>
                למחוק את התאריך
              </button>
            ) : null}
          </form>
        )}
      </div>
    </section>
  );
}
