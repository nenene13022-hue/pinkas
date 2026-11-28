import { generateForLesson, generateOne, templateIds } from "./quiz-generate.ts";
import type { SessionQuestion } from "./quiz-session.ts";
import { mulberry32, type Rng } from "./rng.ts";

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
 * Open mistakes, as fresh draws of the templates that were answered wrong:
 * the same kind of question, with new numbers.
 */
export function reviewQueue(
  mistakes: readonly string[],
  lessons: readonly ReviewLesson[],
  rng: Rng,
): ReviewItem[] {
  const open = new Set(mistakes);
  const queue: ReviewItem[] = [];
  for (const lesson of lessons) {
    for (const id of templateIds(lesson.lessonId)) {
      if (!open.has(id)) continue;
      const question = generateOne(lesson.lessonId, id, rng);
      if (question) queue.push({ ...question, courseId: lesson.courseId, lessonTitle: lesson.lessonTitle });
    }
  }
  return queue;
}

/** Topic refs for the templates, for weak topics on the dashboard. */
export function templateTopics(lessonId: string) {
  return generateForLesson(lessonId, mulberry32(1)).map((question) => ({ id: question.id, topic: question.topic }));
}
