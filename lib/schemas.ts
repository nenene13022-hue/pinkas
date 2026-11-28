import { z } from "zod";

export const courseSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  order: z.number().int().positive(),
  title: z.string().min(1),
  shortTitle: z.string().min(1),
  institution: z.string().min(1),
  lecturer: z.string().min(1),
  blurb: z.string().min(1),
  status: z.literal("active"),
});

export const lessonMetaSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  order: z.number().int().positive(),
  title: z.string().min(1),
  kicker: z.string().min(1),
  readMinutes: z.number().int().positive(),
  homework: z.string().min(1),
  summary: z.string().min(1),
});

export const flashcardSchema = z.object({
  id: z.string().min(1),
  topic: z.string().min(1),
  front: z.string().min(1),
  back: z.string().min(1),
});

export const formulaSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  expression: z.string().min(1),
  note: z.string().min(1),
});

export const questionSchema = z
  .object({
    id: z.string().min(1),
    topic: z.string().min(1),
    prompt: z.string().min(1),
    choices: z.array(z.string().min(1)).min(3).max(5),
    answer: z.number().int().nonnegative(),
    explanation: z.string().min(1),
    calc: z.boolean().optional(),
  })
  .refine((question) => question.answer < question.choices.length, {
    message: "answer index is outside choices",
  });

export const upcomingSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  blurb: z.string().min(1),
});

export type CourseMeta = z.infer<typeof courseSchema>;
export type LessonMeta = z.infer<typeof lessonMetaSchema>;
export type Flashcard = z.infer<typeof flashcardSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Formula = z.infer<typeof formulaSchema>;
export type UpcomingCourse = z.infer<typeof upcomingSchema>;
