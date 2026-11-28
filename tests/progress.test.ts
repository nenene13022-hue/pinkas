import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCard,
  applyLessonQuiz,
  applyLooseAnswers,
  applyMixedQuiz,
  emptyProgress,
  lessonKey,
  lessonStats,
  mistakeIds,
  parseProgress,
  scorePercent,
  weakTopics,
} from "../lib/progress-logic.ts";

const key = lessonKey("economics", "national-accounts");

test("score rounds to the nearest percent", () => {
  assert.equal(scorePercent(3, 4), 75);
  assert.equal(scorePercent(0, 0), 0);
});

test("a full lesson attempt stores the best score and open mistakes", () => {
  const at = "2026-11-28T00:00:00.000Z";
  const state = applyLessonQuiz(
    emptyProgress(),
    key,
    [
      { id: "l1-q01", correct: true, selectedIndex: 1 },
      { id: "l1-q02", correct: false, selectedIndex: 0 },
    ],
    at,
  );
  const stats = lessonStats(state, key);
  assert.equal(stats.attempts, 1);
  assert.equal(stats.lastScore, 50);
  assert.equal(stats.bestScore, 50);
  assert.deepEqual(mistakeIds(state), ["l1-q02"]);
  assert.equal(state.studyDays.length, 1);

  const better = applyLessonQuiz(
    state,
    key,
    [
      { id: "l1-q01", correct: true, selectedIndex: 1 },
      { id: "l1-q02", correct: true, selectedIndex: 2 },
    ],
    at,
  );
  assert.equal(lessonStats(better, key).bestScore, 100);
  assert.equal(lessonStats(better, key).attempts, 2);
  assert.deepEqual(mistakeIds(better), []);
});

test("reviewing a mistake clears it without changing the lesson score", () => {
  const at = "2026-11-28T00:00:00.000Z";
  const started = applyLessonQuiz(
    emptyProgress(),
    key,
    [{ id: "l1-q08", correct: false, selectedIndex: 1 }],
    at,
  );
  const reviewed = applyLooseAnswers(
    started,
    [{ lessonKey: key, results: [{ id: "l1-q08", correct: true, selectedIndex: 0 }] }],
    at,
  );
  assert.equal(lessonStats(reviewed, key).attempts, 1);
  assert.equal(lessonStats(reviewed, key).lastScore, 0);
  assert.deepEqual(mistakeIds(reviewed), []);
});

test("a mixed quiz keeps its own score and flags weak topics", () => {
  const at = "2026-11-28T00:00:00.000Z";
  const state = applyMixedQuiz(
    emptyProgress(),
    "economics",
    [
      {
        lessonKey: key,
        results: [{ id: "l1-q12", correct: false, selectedIndex: 0 }],
      },
    ],
    0,
    1,
    at,
  );
  assert.equal(lessonStats(state, key).attempts, 0);
  assert.equal(state.courses.economics?.lastScore, 0);
  const topics = weakTopics(
    state,
    [{ id: "l1-q12", topic: "גירעון תקציבי", lessonKey: key, lessonTitle: "חשבונאות לאומית" }],
    [],
  );
  assert.equal(topics[0]?.topic, "גירעון תקציבי");
  assert.equal(topics[0]?.count, 1);

  const withCard = applyCard(state, "l1-c13", false, at);
  const both = weakTopics(
    withCard,
    [{ id: "l1-q12", topic: "גירעון תקציבי", lessonKey: key, lessonTitle: "חשבונאות לאומית" }],
    [{ id: "l1-c13", topic: "גירעון תקציבי", lessonKey: key, lessonTitle: "חשבונאות לאומית" }],
  );
  assert.equal(both[0]?.count, 2);
});

test("broken storage falls back to an empty notebook", () => {
  assert.equal(parseProgress("not json").lessons && true, true);
  assert.deepEqual(parseProgress(null), emptyProgress());
});
