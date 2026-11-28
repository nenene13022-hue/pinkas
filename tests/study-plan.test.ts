import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { applyCard, emptyProgress, groupByLesson, todayISO } from "../lib/progress-logic.ts";
import { generateForLesson, templateIds } from "../lib/quiz-generate.ts";
import { reviewQueue, templateTopics, type ReviewItem } from "../lib/review-queue.ts";
import { mulberry32 } from "../lib/rng.ts";
import type { SessionQuestion } from "../lib/quiz-session.ts";
import { activityOn, buildExam, daysUntil, EXAM, examPassed, orderCards, streak } from "../lib/study-plan.ts";

const lessons = [
  { dir: "01-national-accounts", id: "national-accounts" },
  { dir: "02-consumption", id: "consumption" },
];

function bank(): SessionQuestion[] {
  return lessons.flatMap(({ dir, id }) =>
    (JSON.parse(fs.readFileSync(`content/courses/economics/lessons/${dir}/quiz.json`, "utf8")) as SessionQuestion[]).map(
      (question) => ({ ...question, lessonId: id }),
    ),
  );
}

test("exam has 20 distinct questions, half calculations, with a valid answer each", () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const exam = buildExam(bank(), {}, mulberry32(seed));
    assert.equal(exam.length, EXAM.questions);
    assert.equal(new Set(exam.map((question) => question.id)).size, EXAM.questions);
    assert.equal(exam.filter((question) => question.calc).length, EXAM.questions / 2);
    for (const question of exam) {
      assert.ok(question.answer >= 0 && question.answer < question.choices.length, question.id);
      assert.equal(new Set(question.choices).size, question.choices.length, question.id);
    }
  }
});

test("five-choice draws never pad with worded filler", () => {
  for (const { id } of lessons) {
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const question of generateForLesson(id, mulberry32(seed), { choices: 5 })) {
        assert.ok(question.choices.length >= 4, question.id);
        const correct = question.choices[question.answer];
        const filler = [`לא ${correct}`, `במקום: ${correct}`, `${correct} אינו נכון`, `ההפך מ: ${correct}`];
        for (const choice of question.choices) {
          assert.ok(!filler.includes(choice), `${question.id}: ${choice}`);
        }
      }
    }
  }
  const five = generateForLesson("national-accounts", mulberry32(3), { choices: 5 }).filter((q) => q.choices.length === 5);
  assert.ok(five.length > 0, "some templates reach five choices");
});

test("default draws still have four choices unless a template asks for five", () => {
  const defaults = generateForLesson("consumption", mulberry32(9));
  for (const question of defaults) {
    if (question.id !== "l2-decrease" && question.id !== "l2-transfer") assert.equal(question.choices.length, 4, question.id);
  }
});

test("pass mark is 12 of 20", () => {
  assert.equal(examPassed(11), false);
  assert.equal(examPassed(12), true);
});

test("review brings back generated mistakes with fresh numbers", () => {
  const items: ReviewItem[] = bank().map((question) => ({ ...question, courseId: "economics", lessonTitle: "x" }));
  const calcId = templateIds("national-accounts")[1];
  const queue = reviewQueue(
    items,
    [items[0].id, calcId, "gone-id"],
    lessons.map(({ id }) => ({ courseId: "economics", lessonId: id, lessonTitle: id })),
    mulberry32(5),
  );
  assert.deepEqual(
    queue.map((question) => question.id),
    [items[0].id, calcId],
  );
  assert.equal(queue[1].calc, true);
  assert.equal(queue[1].lessonId, "national-accounts");
  assert.equal(queue[1].courseId, "economics");
});

test("template topics cover every template", () => {
  for (const { id } of lessons) {
    assert.deepEqual(
      templateTopics(id).map((item) => item.id),
      templateIds(id),
    );
  }
});

test("cards: missed first by misses, then unseen, then known oldest first", () => {
  const cards = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  const records = {
    a: { known: true, misses: 0, at: "2026-01-03T00:00:00Z" },
    b: { known: false, misses: 1, at: "2026-01-01T00:00:00Z" },
    d: { known: true, misses: 2, at: "2026-01-01T00:00:00Z" },
    e: { known: false, misses: 3, at: "2026-01-01T00:00:00Z" },
  };
  assert.deepEqual(orderCards(cards, records, "smart").map((card) => card.id), ["e", "b", "c", "d", "a"]);
  assert.deepEqual(orderCards(cards, records, "missed").map((card) => card.id), ["e", "b"]);
  assert.deepEqual(orderCards(cards, {}, "missed"), []);
});

test("activity counts distinct items touched today", () => {
  const now = new Date();
  const at = now.toISOString();
  const old = new Date(now.getTime() - 3 * 86_400_000).toISOString();
  let state = emptyProgress();
  state.lessons["economics/x"] = {
    attempts: 1,
    lastScore: 50,
    bestScore: 50,
    questions: {
      q1: { correct: true, selectedIndex: 0, at },
      q2: { correct: false, selectedIndex: 1, at },
      q3: { correct: true, selectedIndex: 0, at: old },
    },
  };
  state = applyCard(state, "c1", true, at);
  assert.deepEqual(activityOn(state), { questions: 2, cards: 1 });
  assert.ok(state.studyDays.includes(todayISO()), "a card counts as a study day");
});

test("streak counts back from today, or from yesterday before today's study", () => {
  const today = new Date(2026, 10, 28);
  const day = (offset: number) => todayISO(new Date(2026, 10, 28 + offset));
  assert.equal(streak([day(0), day(-1), day(-2), day(-4)], today), 3);
  assert.equal(streak([day(-1), day(-2)], today), 2);
  assert.equal(streak([day(-2)], today), 0);
});

test("days until the exam", () => {
  const today = new Date(2026, 10, 28, 22, 30);
  assert.equal(daysUntil("2026-11-28", today), 0);
  assert.equal(daysUntil("2026-12-01", today), 3);
  assert.equal(daysUntil("2026-11-27", today), -1);
  assert.equal(daysUntil("", today), null);
});

test("groupByLesson drops unknown keys and keeps only graded fields", () => {
  const groups = groupByLesson(
    [
      { id: "a", correct: true, selectedIndex: 0, lessonId: "x" },
      { id: "b", correct: false, selectedIndex: 2, lessonId: "y" },
      { id: "c", correct: false, selectedIndex: 1, lessonId: "x" },
      { id: "d", correct: false, selectedIndex: 1, lessonId: "gone" },
    ],
    (result) => (result.lessonId === "gone" ? null : `k/${result.lessonId}`),
  );
  assert.deepEqual(groups, [
    { lessonKey: "k/x", results: [{ id: "a", correct: true, selectedIndex: 0 }, { id: "c", correct: false, selectedIndex: 1 }] },
    { lessonKey: "k/y", results: [{ id: "b", correct: false, selectedIndex: 2 }] },
  ]);
});
