import { Dashboard } from "@/components/progress/dashboard";
import { getCatalog } from "@/lib/content";
import { lessonKey } from "@/lib/progress-logic";

export const metadata = { title: "התקדמות" };

export default async function ProgressPage() {
  const { courses } = await getCatalog();
  return (
    <Dashboard
      courses={courses.map((course) => ({
        id: course.id,
        title: course.title,
        lessons: course.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          kicker: lesson.kicker,
        })),
      }))}
      questions={courses.flatMap((course) =>
        course.lessons.flatMap((lesson) =>
          lesson.questions.map((question) => ({
            id: question.id,
            topic: question.topic,
            lessonKey: lessonKey(course.id, lesson.id),
            lessonTitle: lesson.title,
          })),
        ),
      )}
      cards={courses.flatMap((course) =>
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
