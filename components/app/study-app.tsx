"use client";

import { CourseScreen } from "@/components/course/course-screen";
import { ExamSimulation } from "@/components/course/exam-simulation";
import { MixedQuiz } from "@/components/course/mixed-quiz";
import { HomeScreen } from "@/components/home/home-screen";
import { LessonScreen } from "@/components/lesson/lesson-screen";
import { Dashboard } from "@/components/progress/dashboard";
import { ReviewScreen } from "@/components/review/review-screen";
import { useHashPath } from "@/lib/hash-router";
import type { Catalog } from "@/lib/content";
import { lessonKey } from "@/lib/progress-logic";
import { templateTopics } from "@/lib/review-queue";

export function StudyApp({ catalog }: { catalog: Catalog }) {
  const path = useHashPath();
  const parts = path.split("/").filter(Boolean);

  if (parts[0] === "progress") {
    return (
      <Dashboard
        courses={catalog.courses.map((course) => ({
          id: course.id,
          title: course.title,
          lessons: course.lessons.map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            kicker: lesson.kicker,
          })),
        }))}
        questions={catalog.courses.flatMap((course) =>
          course.lessons.flatMap((lesson) =>
            [...lesson.questions, ...templateTopics(lesson.id)].map((question) => ({
              id: question.id,
              topic: question.topic,
              lessonKey: lessonKey(course.id, lesson.id),
              lessonTitle: lesson.title,
            })),
          ),
        )}
        cards={catalog.courses.flatMap((course) =>
          course.lessons.flatMap((lesson) =>
            lesson.cards.map((card) => ({
              id: card.id,
              topic: card.topic,
              lessonKey: lessonKey(course.id, lesson.id),
              lessonTitle: lesson.title,
            })),
          ),
        )}
      />
    );
  }

  if (parts[0] === "review") {
    return (
      <ReviewScreen
        bank={catalog.courses.flatMap((course) =>
          course.lessons.flatMap((lesson) =>
            lesson.questions.map((question) => ({
              ...question,
              courseId: course.id,
              lessonId: lesson.id,
              lessonTitle: lesson.title,
            })),
          ),
        )}
        lessons={catalog.courses.flatMap((course) =>
          course.lessons.map((lesson) => ({
            courseId: course.id,
            lessonId: lesson.id,
            lessonTitle: lesson.title,
          })),
        )}
      />
    );
  }

  if (parts[0] === "course" && parts[1]) {
    const course = catalog.courses.find((item) => item.id === parts[1]);
    if (!course) {
      return <Missing title="הקורס לא נמצא" />;
    }
    if (parts[2] === "exam") {
      return (
        <ExamSimulation
          courseId={course.id}
          courseTitle={course.title}
          lessons={course.lessons.map((lesson) => ({
            id: lesson.id,
            questions: lesson.questions.map((question) => ({ ...question, lessonId: lesson.id })),
          }))}
        />
      );
    }
    if (parts[2] === "quiz") {
      return (
        <MixedQuiz
          courseId={course.id}
          courseTitle={course.title}
          lessons={course.lessons.map((lesson) => ({ id: lesson.id, questions: lesson.questions }))}
        />
      );
    }
    if (parts[2] === "lesson" && parts[3]) {
      const index = course.lessons.findIndex((lesson) => lesson.id === parts[3]);
      const lesson = course.lessons[index];
      if (!lesson) return <Missing title="השיעור לא נמצא" />;
      const next = course.lessons[index + 1];
      return (
        <LessonScreen
          courseId={course.id}
          courseTitle={course.title}
          lecturer={course.lecturer}
          institution={course.institution}
          lessonId={lesson.id}
          kicker={lesson.kicker}
          title={lesson.title}
          homework={lesson.homework}
          body={lesson.body}
          cards={lesson.cards}
          formulas={lesson.formulas}
          questions={lesson.questions}
          nextLesson={next ? { id: next.id, title: next.title, kicker: next.kicker } : null}
        />
      );
    }
    return (
      <CourseScreen
        courseId={course.id}
        title={course.title}
        lecturer={course.lecturer}
        institution={course.institution}
        blurb={course.blurb}
        lessons={course.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          kicker: lesson.kicker,
          summary: lesson.summary,
          homework: lesson.homework,
          readMinutes: lesson.readMinutes,
          cards: lesson.cards.length,
          questions: lesson.questions.length,
        }))}
      />
    );
  }

  return (
    <HomeScreen
      upcoming={catalog.upcoming}
      courses={catalog.courses.map((course) => ({
        id: course.id,
        title: course.title,
        institution: course.institution,
        lecturer: course.lecturer,
        blurb: course.blurb,
        lessons: course.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          kicker: lesson.kicker,
          summary: lesson.summary,
          homework: lesson.homework,
        })),
      }))}
    />
  );
}

function Missing({ title }: { title: string }) {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
    </div>
  );
}
