import type { CardRecord, ProgressState } from "./progress-logic.ts";
import { answeredTemplates, todayISO } from "./progress-logic.ts";
import { generateOne, templateIds } from "./quiz-generate.ts";
import { practiceOrder, takePractice, type SeenInfo, type SessionQuestion } from "./quiz-session.ts";
import { mulberry32, shuffleWith, type Rng } from "./rng.ts";

/* ---------- Flashcards ---------- */

export type CardMode = "smart" | "missed";

/**
 * Smart order: cards marked "not yet" first (most misses first), then cards
 * never seen, then known cards, the longest-unseen first. "missed" keeps only
 * cards whose last mark was "not yet".
 */
export function orderCards<T extends { id: string }>(
  cards: readonly T[],
  records: Record<string, CardRecord>,
  mode: CardMode,
): T[] {
  const index = new Map(cards.map((card, i) => [card.id, i]));
  const missed = cards.filter((card) => records[card.id] && !records[card.id].known);
  missed.sort(
    (a, b) => records[b.id].misses - records[a.id].misses || index.get(a.id)! - index.get(b.id)!,
  );
  if (mode === "missed") return missed;
  const unseen = cards.filter((card) => !records[card.id]);
  const known = cards.filter((card) => records[card.id]?.known);
  known.sort((a, b) => records[a.id].at.localeCompare(records[b.id].at));
  return [...missed, ...unseen, ...known];
}

/* ---------- Daily activity ---------- */

export const DAILY_GOAL = { questions: 12, cards: 10 } as const;

/** Questions answered (repeats included) and distinct cards touched on a given local day. */
export function activityOn(state: ProgressState, day = todayISO()) {
  const questions = state.answered?.day === day ? state.answered.count : answeredTemplates(state, day);
  let cards = 0;
  for (const record of Object.values(state.cards)) {
    if (todayISO(new Date(record.at)) === day) cards += 1;
  }
  return { questions, cards };
}

/** Consecutive study days ending today, or yesterday if today has no study yet. */
export function streak(studyDays: readonly string[], today = new Date()) {
  const days = new Set(studyDays);
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days.has(todayISO(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days.has(todayISO(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

/** Whole days from today until an ISO date (yyyy-mm-dd). Negative once it has passed. */
export function daysUntil(isoDate: string, today = new Date()) {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return null;
  const target = Date.UTC(year, month - 1, day);
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - start) / 86_400_000);
}

/* ---------- Exam simulation ---------- */

/** The real economics exam, as described in lesson 1: 20 questions, 2.5 hours, 12 correct to pass. */
export const EXAM = { questions: 20, minutes: 150, passCorrect: 12 } as const;

/** One exam question by its template and seed: enough to draw the very same question again. */
export type ExamSlot = { lessonId: string; id: string; seed: number };

/**
 * Twenty booklet-style questions, spread evenly: the lessons' counts
 * differ by one at most, and which ones give the extra question is drawn anew for every exam.
 */
export function buildExam(lessonIds: readonly string[], seen: Record<string, SeenInfo>, rng: Rng) {
  const base = Math.floor(EXAM.questions / Math.max(lessonIds.length, 1));
  const extra = new Set(shuffleWith(lessonIds, rng).slice(0, EXAM.questions - base * lessonIds.length));
  const slots = lessonIds.flatMap((lessonId) => {
    const templates = practiceOrder(templateIds(lessonId).map((id) => ({ id })), seen, rng);
    return takePractice(templates, base + (extra.has(lessonId) ? 1 : 0), rng).map(
      ({ id }): ExamSlot => ({ lessonId, id, seed: Math.floor(rng() * 0x7fffffff) }),
    );
  });
  return shuffleWith(slots, rng);
}

/** The questions behind the slots. Null when one of them no longer exists. */
export function drawExam(slots: readonly ExamSlot[]): SessionQuestion[] | null {
  const deck = slots.map((slot) => generateOne(slot.lessonId, slot.id, mulberry32(slot.seed)));
  return deck.every((question) => question !== null) ? deck : null;
}

/** Changes whenever a question would read differently, for example after the site was updated. */
export function examFingerprint(deck: readonly SessionQuestion[]) {
  let hash = 5381;
  for (const char of JSON.stringify(deck.map((q) => [q.prompt, q.choices, q.answer]))) hash = (Math.imul(hash, 33) ^ char.charCodeAt(0)) >>> 0;
  return hash;
}

export function examPassed(correct: number) {
  return correct >= EXAM.passCorrect;
}
