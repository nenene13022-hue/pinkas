import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  courseSchema,
  flashcardSchema,
  formulaSchema,
  lessonMetaSchema,
  questionSchema,
  upcomingSchema,
  type Flashcard,
  type Formula,
  type LessonMeta,
  type Question,
  type UpcomingCourse,
} from "./schemas";

export type Lesson = LessonMeta & {
  body: string;
  cards: Flashcard[];
  formulas: Formula[];
  questions: Question[];
};

export type Course = z.infer<typeof courseSchema> & {
  lessons: Lesson[];
};

export type Catalog = {
  courses: Course[];
  upcoming: UpcomingCourse[];
};

const contentRoot = path.join(process.cwd(), "content");

function readJson(file: string): unknown {
  return JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
}

function assertUnique(courses: Course[]) {
  const seen = new Set<string>();
  for (const course of courses) {
    for (const lesson of course.lessons) {
      for (const item of [...lesson.cards, ...lesson.formulas, ...lesson.questions]) {
        if (seen.has(item.id)) {
          throw new Error(`Duplicate content id: ${item.id}`);
        }
        seen.add(item.id);
      }
    }
  }
}

export async function getCatalog(): Promise<Catalog> {
  const coursesDir = path.join(contentRoot, "courses");
  const dirs = fs
    .readdirSync(coursesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory());

  const courses: Course[] = dirs.map((dir) => {
    const base = path.join(coursesDir, dir.name);
    const meta = courseSchema.parse(readJson(path.join(base, "course.json")));
    const lessonsDir = path.join(base, "lessons");
    const lessonDirs = fs
      .readdirSync(lessonsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory());

    const lessons: Lesson[] = lessonDirs.map((lessonDir) => {
      const lessonBase = path.join(lessonsDir, lessonDir.name);
      const lessonMeta = lessonMetaSchema.parse(readJson(path.join(lessonBase, "lesson.json")));
      const body = fs.readFileSync(path.join(lessonBase, "summary.md"), "utf8");
      const cards = z
        .array(flashcardSchema)
        .min(15, `${lessonMeta.id} needs at least 15 flashcards`)
        .parse(readJson(path.join(lessonBase, "flashcards.json")));
      const questions = z
        .array(questionSchema)
        .min(15, `${lessonMeta.id} needs at least 15 quiz questions`)
        .parse(readJson(path.join(lessonBase, "quiz.json")));
      const formulas = z
        .array(formulaSchema)
        .min(4, `${lessonMeta.id} needs a formula sheet`)
        .parse(readJson(path.join(lessonBase, "formulas.json")));
      return { ...lessonMeta, body, cards, formulas, questions };
    });

    lessons.sort((a, b) => a.order - b.order);
    return { ...meta, lessons };
  });

  courses.sort((a, b) => a.order - b.order);
  assertUnique(courses);

  const upcoming = z
    .array(upcomingSchema)
    .parse(readJson(path.join(contentRoot, "upcoming.json")));

  return { courses, upcoming };
}

export async function getCourse(courseId: string) {
  const { courses } = await getCatalog();
  return courses.find((course) => course.id === courseId) ?? null;
}

export async function getLesson(courseId: string, lessonId: string) {
  const course = await getCourse(courseId);
  if (!course) return null;
  const lesson = course.lessons.find((item) => item.id === lessonId) ?? null;
  if (!lesson) return null;
  return { course, lesson };
}
