import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { clearProgress, packBackup, restoreAll, unpackBackup } from "../lib/backup.ts";
import { applyLessonQuiz, applyLooseAnswers, emptyProgress, parseProgress } from "../lib/progress-logic.ts";
import { generateOne, liveQuestionIds, stated, statedDec } from "../lib/quiz-generate.ts";
import { buildPracticeSession, MIXED_QUESTIONS } from "../lib/quiz-practice.ts";
import { seenWithoutStale } from "../lib/quiz-history.ts";
import { mulberry32 } from "../lib/rng.ts";
import { activityOn, buildExam, drawExam, examFingerprint } from "../lib/study-plan.ts";

class Store {
  map = new Map<string, string>();
  failOn = "";
  constructor(data: Record<string, string>) { this.map = new Map(Object.entries(data)); }
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { if (k === this.failOn) { this.failOn = ""; throw new Error("full"); } this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
  all() { return Object.fromEntries(this.map); }
}

test("restoring replaces everything of ours and nothing else", () => {
  const store = new Store({ "pinkas-exam-v1-x": "open", "pinkas-slips-v1": "old", other: "keep" });
  restoreAll(store, { "pinkas-slips-v1": "new" });
  assert.deepEqual(store.all(), { other: "keep", "pinkas-slips-v1": "new" });
});

test("a restore that fails midway leaves the device as it was", () => {
  const before = { "pinkas-a": "1", "pinkas-b": "2" };
  const store = new Store(before);
  store.failOn = "pinkas-d";
  assert.throws(() => restoreAll(store, { "pinkas-c": "3", "pinkas-d": "4" }));
  assert.deepEqual(store.all(), before);
  assert.throws(() => unpackBackup(packBackup({})), /ריק/);
});

test("reset keeps only the settings", () => {
  const store = new Store({ "pinkas-theme": "dark", "pinkas-exam-date-v1": "2027-01-01", "pinkas-slips-v1": "x", "pinkas-exam-history-v1": "y", other: "z" });
  clearProgress(store);
  assert.deepEqual(store.all(), { "pinkas-theme": "dark", "pinkas-exam-date-v1": "2027-01-01", other: "z" });
});

const ALL = ["national-accounts", "consumption", "keynes", "open-banks", "combined-model", "balance-of-payments", "fx-and-review"];

test("seven lessons: every exam has 20 questions, two or three from each, and redraws itself from its slots", () => {
  const short = new Set<string>();
  for (let seed = 1; seed <= 60; seed += 1) {
    const slots = buildExam(ALL, {}, mulberry32(seed));
    assert.equal(slots.length, 20);
    assert.equal(new Set(slots.map((slot) => slot.id)).size, 20);
    for (const id of ALL) {
      const count = slots.filter((slot) => slot.lessonId === id).length;
      assert.ok(count === 2 || count === 3, `${id}: ${count}`);
      if (count === 2) short.add(id);
    }
    const deck = drawExam(slots)!;
    const again = drawExam(JSON.parse(JSON.stringify(slots)))!;
    assert.deepEqual(again, deck);
    assert.equal(examFingerprint(again), examFingerprint(deck));
  }
  assert.equal(short.size, 7, "the lesson with fewer questions rotates");
  assert.equal(drawExam([{ lessonId: "keynes", id: "gone", seed: 1 }]), null);
});

test("today's counter counts questions, not kinds of questions, and skips blanks", () => {
  const at = new Date().toISOString();
  const right = (id: string, selectedIndex = 0) => ({ id, correct: true, selectedIndex });
  let state = applyLessonQuiz(emptyProgress(), "e/a", [right("q1"), right("q2")], at);
  state = applyLessonQuiz(state, "e/a", [right("q1"), right("q2")], at);
  state = applyLooseAnswers(state, [{ lessonKey: "e/a", results: [right("q1"), right("q3", -1)] }], at);
  assert.equal(activityOn(parseProgress(JSON.stringify(state))).questions, 5);
  assert.equal(activityOn(state, "2020-01-01").questions, 0);
});

test("answers to removed questions are dropped from the practice history", () => {
  const live = liveQuestionIds();
  const id = [...live][0];
  const info = { at: "2026-01-01", correct: true };
  assert.deepEqual(seenWithoutStale({ version: 1, items: { [id]: info, "old-1": info } }, live).items, { [id]: info });
});

test("lesson summaries keep every equation inside $...$", () => {
  const root = new URL("../content/courses/economics/lessons/", import.meta.url);
  for (const dir of readdirSync(root)) {
    const text = readFileSync(new URL(`${dir}/summary.md`, root), "utf8").replace(/\$\$[\s\S]*?\$\$/g, "").replace(/\$[^$\n]+\$/g, "");
    const loose = text.match(/[A-Za-z0-9)*]\s*[=×÷−+]\s*[−(]?[A-Za-z0-9Δ].*/g);
    assert.equal(loose, null, `${dir}: ${loose}`);
    assert.doesNotMatch(text, /Y\\?\*(?!\*)|\d[A-Z]/, dir);
  }
});

const amount = (text: string) => Number(/(?:ב־|בסך )([\d,]+)/.exec(text)![1].replaceAll(",", ""));

test("closing a gap: only one choice closes it, also at MPC 0.5", () => {
  for (let seed = 1; seed <= 1500; seed += 1) {
    const q = generateOne("keynes", "l3-policy", mulberry32(seed))!;
    const tax = Number(/תשלומי העברה של .*? = ([\d,]+);/.exec(q.explanation)![1].replaceAll(",", ""));
    const og = Number(/גודל פער התוצר, ([\d,]+)/.exec(q.explanation)![1].replaceAll(",", ""));
    const gap = Number(/הפער הדפלציוני ([\d,]+)/.exec(q.explanation)![1].replaceAll(",", ""));
    const right = q.choices.filter((c) => {
      if (c.startsWith("להקטין את הצריכה")) return false;
      if (c.includes("ולגבות")) return amount(c) === og;
      if (c.includes("מבלי לגבות")) return amount(c) === gap;
      return amount(c) === tax;
    });
    assert.deepEqual(right, [q.choices[q.answer]], q.prompt);
  }
});

test("a tax rise at full employment: actual output falling by the right amount is never a wrong choice", () => {
  for (let seed = 1; seed <= 1500; seed += 1) {
    const q = generateOne("keynes", "l3-full-employment", mulberry32(seed))!;
    if (!q.prompt.includes("הממשלה תגדיל")) continue;
    const z = amount(q.choices[q.answer]);
    assert.ok(!q.choices.some((c) => c.includes("בפועל תרד") && amount(c) === z), q.prompt);
  }
});

test("balanced trade never offers a surplus of 0", () => {
  for (let seed = 1; seed <= 3000; seed += 1) {
    const q = generateOne("open-banks", "l4-open-equilibrium", mulberry32(seed))!;
    assert.ok(!q.choices.some((c) => /עודף הי(בוא|צוא) 0/.test(c)), q.choices.join(" | "));
  }
});

test("the mixed quiz has the number of questions it promises, from every lesson", () => {
  const lessonIds = ["national-accounts", "consumption", "keynes", "open-banks", "combined-model", "balance-of-payments", "fx-and-review"];
  for (let seed = 1; seed <= 10; seed += 1) {
    const set = buildPracticeSession({ lessonIds, seen: {}, rng: mulberry32(seed), total: MIXED_QUESTIONS });
    assert.equal(set.length, MIXED_QUESTIONS);
    assert.equal(new Set(set.map((q) => q.lessonId)).size, lessonIds.length);
  }
});

test("negative figures use a real minus sign, not a hyphen", () => {
  assert.equal(stated(-50), "(−50)");
  assert.equal(statedDec(-0.5), "(−0.5)");
});
