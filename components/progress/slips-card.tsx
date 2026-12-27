"use client";

import { useSyncExternalStore } from "react";
import { isolateMath } from "@/components/study/isolate";
import { parseSlips, SLIPS_KEY, topSlips } from "@/lib/slips";

const subscribe = (listener: () => void) => {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
};
const read = () => {
  try {
    return localStorage.getItem(SLIPS_KEY) ?? "";
  } catch {
    return "";
  }
};

/** The kinds of mistakes that keep coming back, most frequent first. */
export function SlipsCard() {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  const slips = topSlips(parseSlips(raw || null));
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">הטעויות שחוזרות</h2>
      {slips.length === 0 ? (
        <p className="text-sm text-muted-foreground">אחרי כמה תשובות שגויות יופיע כאן איזה סוג טעות חוזר אצלך הכי הרבה.</p>
      ) : (
        <ul className="space-y-2">
          {slips.map((slip) => (
            <li key={slip.id} className="flex items-start justify-between gap-3 rounded-2xl border bg-card px-4 py-3">
              <span className="text-sm leading-relaxed">{isolateMath(slip.text)}</span>
              <span className="shrink-0 rounded-full bg-destructive/10 px-3 py-1 text-sm font-bold text-destructive">{slip.count}×</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
