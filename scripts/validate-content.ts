import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  courseSchema,
  flashcardSchema,
  formulaSchema,
  lessonMetaSchema,
  questionSchema,
} from "../lib/schemas.ts";

const root = path.join(import.meta.dirname, "..", "content", "courses");
const courses = fs
  .readdirSync(root, { withFileTypes: true })
  .filter((entry) => entry.isDirectory());

assert.ok(courses.length >= 1, "need at least one course");
const ids = new Set<string>();

for (const courseDir of courses) {
  const base = path.join(root, courseDir.name);
  const course = courseSchema.parse(JSON.parse(fs.readFileSync(path.join(base, "course.json"), "utf8")));
  const lessons = fs
    .readdirSync(path.join(base, "lessons"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory());
  assert.ok(lessons.length >= 1, `${course.id} has no lessons`);

  for (const lessonDir of lessons) {
    const lessonBase = path.join(base, "lessons", lessonDir.name);
    const lesson = lessonMetaSchema.parse(
      JSON.parse(fs.readFileSync(path.join(lessonBase, "lesson.json"), "utf8")),
    );
    const body = fs.readFileSync(path.join(lessonBase, "summary.md"), "utf8");
    const cards = z.array(flashcardSchema).parse(
      JSON.parse(fs.readFileSync(path.join(lessonBase, "flashcards.json"), "utf8")),
    );
    const formulas = z.array(formulaSchema).min(4).parse(
      JSON.parse(fs.readFileSync(path.join(lessonBase, "formulas.json"), "utf8")),
    );
    const questions = z.array(questionSchema).parse(
      JSON.parse(fs.readFileSync(path.join(lessonBase, "quiz.json"), "utf8")),
    );
    assert.ok(cards.length >= 15, `${lesson.id} cards: ${cards.length}`);
    assert.ok(questions.length >= 50, `${lesson.id} questions: ${questions.length}`);
    assert.equal(
      questions.filter((question) => question.calc).length,
      0,
      `${lesson.id} keeps fixed-number exercises out of the practice bank`,
    );
    assert.ok(body.includes("$$"), `${lesson.id} has no formula`);
    for (const item of [...cards, ...formulas, ...questions]) {
      assert.ok(!ids.has(item.id), `duplicate id ${item.id}`);
      ids.add(item.id);
    }
    console.log(`${course.shortTitle} / ${lesson.title}: ${cards.length} cards, ${questions.length} questions`);
  }
}

const consumption = fs.readFileSync(
  path.join(root, "economics", "lessons", "02-consumption", "summary.md"),
  "utf8",
);
assert.ok(consumption.includes("100 + 0.7"));
assert.ok(consumption.includes("Y_d = Y - TN - SB"));
