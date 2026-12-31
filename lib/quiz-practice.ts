import { generateForLesson } from "./quiz-generate.ts";
import { shuffleWith, type Rng } from "./rng.ts";
import { practiceOrder, takePractice, type SeenInfo, type SessionQuestion } from "./quiz-session.ts";

/** Questions in the mixed quiz, however many lessons the course has. */
export const MIXED_QUESTIONS = 12;

/**
 * A practice set drawn fresh from the templates of the given lessons: the
 * templates answered wrong come first, then unseen ones, then the rest.
 * With a total, the lessons share it evenly and chance picks who gives one more.
 */
export function buildPracticeSession({
  lessonIds,
  seen,
  rng,
  perLesson = 10,
  total,
}: {
  lessonIds: readonly string[];
  seen: Record<string, SeenInfo>;
  rng: Rng;
  perLesson?: number;
  total?: number;
}): SessionQuestion[] {
  const order = total === undefined ? lessonIds : shuffleWith([...lessonIds], rng);
  const share = (index: number) =>
    total === undefined ? perLesson : Math.floor(total / order.length) + (index < total % order.length ? 1 : 0);
  const drawn = order.flatMap((lessonId, index) =>
    takePractice(practiceOrder(generateForLesson(lessonId, rng), seen, rng), share(index), rng),
  );
  return shuffleWith(drawn, rng);
}
