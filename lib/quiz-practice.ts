import { generateForLesson } from "./quiz-generate.ts";
import { shuffleWith, type Rng } from "./rng.ts";
import { practiceOrder, takePractice, type SeenInfo, type SessionQuestion } from "./quiz-session.ts";

/**
 * A practice set drawn fresh from the templates of the given lessons: the
 * templates answered wrong come first, then unseen ones, then the rest.
 */
export function buildPracticeSession({
  lessonIds,
  seen,
  rng,
  perLesson,
}: {
  lessonIds: readonly string[];
  seen: Record<string, SeenInfo>;
  rng: Rng;
  perLesson: number;
}): SessionQuestion[] {
  const drawn = lessonIds.flatMap((lessonId) =>
    takePractice(practiceOrder(generateForLesson(lessonId, rng), seen, rng), perLesson, rng),
  );
  return shuffleWith(drawn, rng);
}
