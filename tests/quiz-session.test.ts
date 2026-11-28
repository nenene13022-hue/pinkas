import assert from "node:assert/strict";
import test from "node:test";
import { markAnswered, markShown, parseSeen } from "../lib/quiz-history.ts";
import { buildPracticeSession } from "../lib/quiz-practice.ts";
import { mulberry32 } from "../lib/rng.ts";
import { practiceOrder, type SessionQuestion } from "../lib/quiz-session.ts";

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

test("two practice sessions draw different questions", () => {
  const bank = Array.from({ length: 40 }, (_, index) => question(`bank-${index}`));
  const first = buildPracticeSession({
    bank,
    seen: {},
    rng: mulberry32(11),
    bankPerLesson: 8,
    generatedCount: 4,
  });
  const second = buildPracticeSession({
    bank,
    seen: {},
    rng: mulberry32(29),
    bankPerLesson: 8,
    generatedCount: 4,
  });
  assert.equal(first.length, 12);
  assert.equal(second.length, 12);
  assert.ok(first.some((item) => item.id.startsWith("l1-gen-")));
  assert.notDeepEqual(
    first.map((item) => item.prompt),
    second.map((item) => item.prompt),
  );
  for (const item of first) {
    assert.equal(item.choices[item.answer].length > 0, true);
    assert.equal(new Set(item.choices).size, item.choices.length);
  }
});

test("a mixed session takes questions from both lessons", () => {
  const bank = [
    ...Array.from({ length: 10 }, (_, index) => question(`a${index}`, "national-accounts")),
    ...Array.from({ length: 10 }, (_, index) => question(`b${index}`, "consumption")),
  ];
  const session = buildPracticeSession({
    bank,
    seen: {},
    rng: mulberry32(5),
    bankPerLesson: 4,
    generatedCount: 4,
  });
  assert.ok(session.some((item) => item.lessonId === "national-accounts" && !item.id.startsWith("l")));
  assert.ok(session.some((item) => item.lessonId === "consumption" && item.id.startsWith("b")));
  assert.ok(session.some((item) => item.id.startsWith("l1-gen-")));
  assert.ok(session.some((item) => item.id.startsWith("l2-gen-")));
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
