import { generateForLesson, generateOne, templateIds } from "./quiz-generate.ts";
import { mulberry32 } from "./rng.ts";
import type { SessionQuestion } from "./quiz-session.ts";
import type { Rng } from "./rng.ts";

export type ReviewItem = SessionQuestion & {
  courseId: string;
  lessonTitle: string;
};

export type ReviewLesson = {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
};

/**
 * Open mistakes: bank questions as written, then generated calculations.
 * A wrong calculation is stored under its template id, so it comes back as a
 * fresh draw of the same template, with new numbers.
 */
export function reviewQueue(
  bank: readonly ReviewItem[],
  mistakes: readonly string[],
  lessons: readonly ReviewLesson[],
  rng: Rng,
): ReviewItem[] {
  const open = new Set(mistakes);
  const fromBank = bank.filter((question) => open.has(question.id));
  const generated: ReviewItem[] = [];
  for (const lesson of lessons) {
    for (const id of templateIds(lesson.lessonId)) {
      if (!open.has(id)) continue;
      const question = generateOne(lesson.lessonId, id, rng);
      if (question) generated.push({ ...question, courseId: lesson.courseId, lessonTitle: lesson.lessonTitle });
    }
  }
  return [...fromBank, ...generated];
}

/** Topic refs for generated templates, so weak topics count calculation mistakes too. */
export function templateTopics(lessonId: string) {
  return generateForLesson(lessonId, mulberry32(1)).map((question) => ({ id: question.id, topic: question.topic }));
}
