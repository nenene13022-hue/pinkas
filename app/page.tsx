import { HomeScreen } from "@/components/home/home-screen";
import { getCatalog } from "@/lib/content";

export default async function HomePage() {
  const { courses, upcoming } = await getCatalog();
  return (
    <HomeScreen
      upcoming={upcoming}
      courses={courses.map((course) => ({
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
