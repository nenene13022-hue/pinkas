import assert from "node:assert/strict";
import test from "node:test";
import { markAnswered, markShown, parseSeen } from "../lib/quiz-history.ts";
import { buildPracticeSession } from "../lib/quiz-practice.ts";
import { templateIds } from "../lib/quiz-generate.ts";
import { mulberry32 } from "../lib/rng.ts";
import { practiceOrder, shuffleChoices, type SessionQuestion } from "../lib/quiz-session.ts";

function question(id: string, lessonId = "national-accounts"): SessionQuestion {
  return {
    id,
    lessonId,
    topic: "בדיקה",
    prompt: id,
    choices: ["נכון", "א", "ב", "ג"],
    answer: 0,
    explanation: "נכון",
  };
}

test("wrong answers are chosen before unseen questions", () => {
  const bank = Array.from({ length: 12 }, (_, index) => question(`q${index}`));
  const seen = {
    q3: { at: "2026-11-01T00:00:00.000Z", correct: false },
    q4: { at: "2026-11-02T00:00:00.000Z", correct: false },
  };
  const picked = practiceOrder(bank, seen, mulberry32(1)).slice(0, 2).map((item) => item.id);
  assert.deepEqual(picked.sort(), ["q3", "q4"]);
});

test("after everything was answered correctly, the oldest comes first", () => {
  const bank = [question("new"), question("old"), question("mid")];
  const seen = {
    new: { at: "2026-11-03T00:00:00.000Z", correct: true },
    old: { at: "2026-11-01T00:00:00.000Z", correct: true },
    mid: { at: "2026-11-02T00:00:00.000Z", correct: true },
  };
  assert.equal(practiceOrder(bank, seen, mulberry32(2))[0].id, "old");
});

test("two practice sessions draw the same kinds of questions with different numbers", () => {
  const all = templateIds("national-accounts").length;
  const first = buildPracticeSession({ lessonIds: ["national-accounts"], seen: {}, rng: mulberry32(11), perLesson: all });
  const second = buildPracticeSession({ lessonIds: ["national-accounts"], seen: {}, rng: mulberry32(29), perLesson: all });
  assert.equal(first.length, all);
  assert.deepEqual(
    first.map((item) => item.id).sort(),
    second.map((item) => item.id).sort(),
  );
  assert.notDeepEqual(
    first.map((item) => item.prompt).sort(),
    second.map((item) => item.prompt).sort(),
  );
});

test("a mixed session takes questions from both lessons", () => {
  const session = buildPracticeSession({
    lessonIds: ["national-accounts", "consumption"],
    seen: {},
    rng: mulberry32(5),
    perLesson: 6,
  });
  assert.equal(session.length, 12);
  assert.equal(session.filter((item) => item.lessonId === "national-accounts").length, 6);
  assert.equal(session.filter((item) => item.lessonId === "consumption").length, 6);
});

test("a template answered wrong comes back first", () => {
  const session = buildPracticeSession({
    lessonIds: ["consumption"],
    seen: { "l2-transfer": { at: "2026-11-01T00:00:00.000Z", correct: false } },
    rng: mulberry32(8),
    perLesson: 1,
  });
  assert.equal(session[0].id, "l2-transfer");
});

test("seen history keeps a wrong answer until it is corrected", () => {
  const shown = markShown(parseSeen(null), "q1", "2026-11-01T00:00:00.000Z");
  const wrong = markAnswered(shown, "q1", false, "2026-11-01T00:01:00.000Z");
  const again = markShown(wrong, "q1", "2026-11-02T00:00:00.000Z");
  assert.equal(again.items.q1.correct, false);
  const fixed = markAnswered(again, "q1", true, "2026-11-02T00:02:00.000Z");
  assert.equal(fixed.items.q1.correct, true);
  assert.equal(parseSeen("{").items.q1, undefined);
});

test("booklet order is kept: shuffling leaves a fixed-order question alone", () => {
  const fixed = { choices: ["a", "b", "c", "d", "כל התשובות האחרות שגויות"], answer: 4, fixedOrder: true };
  assert.deepEqual(shuffleChoices(fixed, mulberry32(1)), fixed);
});
