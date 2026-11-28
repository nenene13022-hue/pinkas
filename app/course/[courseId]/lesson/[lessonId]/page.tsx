import { Suspense } from "react";
import { notFound } from "next/navigation";
import { LessonScreen } from "@/components/lesson/lesson-screen";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { getCatalog, getLesson } from "@/lib/content";

export async function generateStaticParams() {
  const { courses } = await getCatalog();
  return courses.flatMap((course) =>
    course.lessons.map((lesson) => ({ courseId: course.id, lessonId: lesson.id })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;
  const found = await getLesson(courseId, lessonId);
  return { title: found?.lesson.title ?? "שיעור" };
}

export default function Page({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LessonPage params={params} />
    </Suspense>
  );
}

async function LessonPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;
  const found = await getLesson(courseId, lessonId);
  if (!found) notFound();
  const { course, lesson } = found;
  const index = course.lessons.findIndex((item) => item.id === lesson.id);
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
      questions={lesson.questions}
      nextLesson={next ? { id: next.id, title: next.title, kicker: next.kicker } : null}
    />
  );
}
