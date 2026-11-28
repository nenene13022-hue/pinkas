import { ReviewScreen } from "@/components/review/review-screen";
import { getCatalog } from "@/lib/content";

export const metadata = { title: "חזרה על טעויות" };

export default async function ReviewPage() {
  const { courses } = await getCatalog();
  const bank = courses.flatMap((course) =>
    course.lessons.flatMap((lesson) =>
      lesson.questions.map((question) => ({
        ...question,
        courseId: course.id,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      })),
    ),
  );
  return <ReviewScreen bank={bank} />;
}
