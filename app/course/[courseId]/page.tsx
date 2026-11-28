import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CourseScreen } from "@/components/course/course-screen";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { getCatalog, getCourse } from "@/lib/content";

export async function generateStaticParams() {
  const { courses } = await getCatalog();
  return courses.map((course) => ({ courseId: course.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const course = await getCourse(courseId);
  return { title: course?.title ?? "קורס" };
}

export default function Page({ params }: { params: Promise<{ courseId: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CoursePage params={params} />
    </Suspense>
  );
}

async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const course = await getCourse(courseId);
  if (!course) notFound();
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
