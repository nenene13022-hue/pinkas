"use client";

import { useSyncExternalStore } from "react";
import { EXAM_HISTORY_KEY, parseHistory, trend } from "@/lib/exam-history";

const subscribe = (listener: () => void) => {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
};
const read = () => {
  try {
    return localStorage.getItem(EXAM_HISTORY_KEY) ?? "";
  } catch {
    return "";
  }
};

/** One bar per exam simulation, with the pass line at 60. */
export function ExamHistoryChart({ empty }: { empty?: string }) {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const history = parseHistory(raw || null).slice(-12);
  if (history.length === 0) {
    return empty ? <p className="text-sm text-muted-foreground">{empty}</p> : null;
  }
  const change = trend(history);
  return (
    <div className="rounded-3xl border bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-bold">הציונים בסימולציות</h3>
        {change !== null ? (
          <span className={change >= 0 ? "text-sm text-success" : "text-sm text-destructive"}>
            {change >= 0 ? `עלייה של ${change} נקודות` : `ירידה של ${-change} נקודות`} בשלוש האחרונות
          </span>
        ) : null}
      </div>
      <div className="relative mt-4 h-40" role="img" aria-label={`ציונים: ${history.map((a) => Math.round((a.correct / a.total) * 100)).join(", ")}`}>
        <div className="absolute inset-x-0 border-t border-dashed border-destructive/60" style={{ bottom: "60%" }}>
          <span className="absolute -top-5 start-0 text-xs text-destructive">60 עובר</span>
        </div>
        <div className="flex h-full items-end gap-1.5">
          {history.map((attempt, index) => {
            const pct = Math.round((attempt.correct / attempt.total) * 100);
            return (
              <div key={index} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <span className="mb-1 text-center text-xs tabular-nums">{pct}</span>
                <div className={pct >= 60 ? "rounded-t-md bg-success" : "rounded-t-md bg-primary/70"} style={{ height: `${Math.max(pct, 3)}%` }} />
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">משמאל לימין, מהישן לחדש. {history.length} מבחנים אחרונים.</p>
    </div>
  );
}
