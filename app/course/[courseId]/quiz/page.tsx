import { Suspense } from "react";
import { notFound } from "next/navigation";
import { MixedQuiz } from "@/components/course/mixed-quiz";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { getCatalog, getCourse } from "@/lib/content";

export async function generateStaticParams() {
  const { courses } = await getCatalog();
  return courses.map((course) => ({ courseId: course.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const course = await getCourse(courseId);
  return { title: course ? `מבחן מעורב · ${course.shortTitle}` : "מבחן" };
}

export default function Page({ params }: { params: Promise<{ courseId: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <QuizPage params={params} />
    </Suspense>
  );
}

async function QuizPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const course = await getCourse(courseId);
  if (!course) notFound();
  return (
    <MixedQuiz
      courseId={course.id}
      courseTitle={course.title}
      lessons={course.lessons.map((lesson) => ({
        id: lesson.id,
        questions: lesson.questions,
      }))}
    />
  );
}
