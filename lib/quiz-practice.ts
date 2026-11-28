import { generateForLesson } from "./quiz-generate.ts";
import { shuffleWith, type Rng } from "./rng.ts";
import {
  practiceOrder,
  shuffleChoices,
  takePractice,
  type SeenInfo,
  type SessionQuestion,
} from "./quiz-session.ts";

export function buildPracticeSession({
  bank,
  seen,
  rng,
  bankPerLesson,
  generatedCount,
  choices,
}: {
  bank: SessionQuestion[];
  seen: Record<string, SeenInfo>;
  rng: Rng;
  bankPerLesson: number;
  generatedCount: number;
  choices?: 4 | 5;
}): SessionQuestion[] {
  const conceptual = bank.filter((question) => !question.calc);
  const lessons = [...new Set(conceptual.map((question) => question.lessonId))];
  const fromBank = lessons.flatMap((lessonId) => {
    const group = conceptual.filter((question) => question.lessonId === lessonId);
    return takePractice(practiceOrder(group, seen, rng), bankPerLesson, rng);
  });
  const perLessonGenerated = Math.max(1, Math.ceil(generatedCount / Math.max(lessons.length, 1)));
  const fromGenerators = lessons.flatMap((lessonId) =>
    takePractice(practiceOrder(generateForLesson(lessonId, rng, { choices }), seen, rng), perLessonGenerated, rng),
  );
  return shuffleWith([...fromBank, ...fromGenerators], rng).map((question) => shuffleChoices(question, rng));
}
