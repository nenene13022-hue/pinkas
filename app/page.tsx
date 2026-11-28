import { StudyApp } from "@/components/app/study-app";
import { getCatalog } from "@/lib/content";

export default async function HomePage() {
  const catalog = await getCatalog();
  return <StudyApp catalog={catalog} />;
}
