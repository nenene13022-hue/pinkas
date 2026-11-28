import type { ReportBoard } from "./reports.ts";
import { shuffleWith, type Rng } from "./rng.ts";

export type SeenInfo = {
  at: string;
  correct: boolean | null;
};

export type SessionQuestion = {
  id: string;
  topic: string;
  prompt: string;
  choices: string[];
  answer: number;
  explanation: string;
  calc?: boolean;
  /** Booklet order: "all the others are wrong" stays last, so choices are never reshuffled. */
  fixedOrder?: boolean;
  /** For each choice, the kind of mistake that leads to it (null for the answer). */
  slips?: (string | null)[];
  /** The three reports, step by step, for questions solved with them. */
  reports?: ReportBoard;
  lessonId: string;
};

export function shuffleChoices<T extends { choices: string[]; answer: number; fixedOrder?: boolean }>(
  question: T,
  rng: Rng,
): T {
  if (question.fixedOrder) return question;
  const correct = question.choices[question.answer];
  const choices = shuffleWith(question.choices, rng);
  const answer = choices.indexOf(correct);
  if (answer < 0) throw new Error(`missing correct choice for ${"id" in question ? String(question.id) : "question"}`);
  return { ...question, choices, answer };
}

export function practiceOrder<T extends { id: string }>(
  items: readonly T[],
  seen: Record<string, SeenInfo>,
  rng: Rng,
): T[] {
  const wrong: T[] = [];
  const unseen: T[] = [];
  const touched: T[] = [];
  const known: T[] = [];
  for (const item of shuffleWith(items, rng)) {
    const record = seen[item.id];
    if (!record) unseen.push(item);
    else if (record.correct === false) wrong.push(item);
    else if (record.correct === null) touched.push(item);
    else known.push(item);
  }
  known.sort((a, b) => seen[a.id].at.localeCompare(seen[b.id].at));
  return [...wrong, ...unseen, ...touched, ...known];
}

export function takePractice<T>(ordered: readonly T[], count: number, rng: Rng): T[] {
  return shuffleWith(ordered.slice(0, Math.min(count, ordered.length)), rng);
}
