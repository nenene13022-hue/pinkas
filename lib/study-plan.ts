import type { CardRecord, ProgressState } from "./progress-logic.ts";
import { todayISO } from "./progress-logic.ts";
import { buildPracticeSession } from "./quiz-practice.ts";
import type { SeenInfo, SessionQuestion } from "./quiz-session.ts";
import type { Rng } from "./rng.ts";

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

/** Distinct questions and cards touched on a given local day. */
export function activityOn(state: ProgressState, day = todayISO()) {
  let questions = 0;
  for (const lesson of Object.values(state.lessons)) {
    for (const record of Object.values(lesson.questions)) {
      if (todayISO(new Date(record.at)) === day) questions += 1;
    }
  }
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

/**
 * Half concepts from the bank, half fresh calculations, with five choices
 * wherever a calculation template has enough real distractors.
 */
export function buildExam(bank: SessionQuestion[], seen: Record<string, SeenInfo>, rng: Rng) {
  const lessons = new Set(bank.map((question) => question.lessonId)).size || 1;
  const half = EXAM.questions / 2;
  const session = buildPracticeSession({
    bank,
    seen,
    rng,
    bankPerLesson: Math.ceil(half / lessons),
    generatedCount: half,
    choices: 5,
  });
  return session.slice(0, EXAM.questions);
}

export function examPassed(correct: number) {
  return correct >= EXAM.passCorrect;
}
