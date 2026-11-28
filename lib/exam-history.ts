export const EXAM_HISTORY_KEY = "pinkas-exam-history-v1";

export type ExamAttempt = { at: string; correct: number; total: number; seconds: number };

export function parseHistory(raw: string | null): ExamAttempt[] {
  try {
    const data = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(data)) return [];
    return data.filter(
      (item): item is ExamAttempt =>
        !!item && typeof item.at === "string" && typeof item.correct === "number" && typeof item.total === "number",
    );
  } catch {
    return [];
  }
}

export function addAttempt(history: ExamAttempt[], attempt: ExamAttempt, keep = 50) {
  return [...history, attempt].slice(-keep);
}

/** Average of the last few scores against the earlier ones: positive means improving. */
export function trend(history: ExamAttempt[], window = 3) {
  if (history.length < window + 1) return null;
  const pct = (a: ExamAttempt) => (a.correct / a.total) * 100;
  const recent = history.slice(-window);
  const before = history.slice(0, -window);
  const avg = (list: ExamAttempt[]) => list.reduce((sum, item) => sum + pct(item), 0) / list.length;
  return Math.round(avg(recent) - avg(before));
}
