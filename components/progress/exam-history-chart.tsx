"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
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
      {/* The top padding holds the figures, so a bar's height is exactly its score. */}
      <div className="mt-4 h-44 pt-5" role="img" aria-label={`ציונים: ${history.map((a) => Math.round((a.correct / a.total) * 100)).join(", ")}`}>
        <div className="relative h-full border-b">
          <div className="absolute inset-x-0 border-t border-dashed border-destructive/60" style={{ bottom: "60%" }}>
            <span className="absolute -top-5 end-0 text-xs text-destructive">60 עובר</span>
          </div>
          <div className="flex h-full items-end gap-1.5 pe-14">
            {history.map((attempt, index) => {
              const pct = Math.round((attempt.correct / attempt.total) * 100);
              return (
                <div
                  key={index}
                  className={cn("relative min-w-0 max-w-16 flex-1 rounded-t-md", pct >= 60 ? "bg-success" : "bg-primary/70")}
                  style={{ height: `${pct}%` }}
                >
                  <span className="absolute inset-x-0 -top-5 mx-auto w-fit bg-card px-0.5 text-xs tabular-nums">{pct}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {history.length === 1 ? "מבחן אחד אחרון." : `מימין לשמאל, מהישן לחדש. ${history.length} מבחנים אחרונים.`}
      </p>
    </div>
  );
}
