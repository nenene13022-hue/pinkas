"use client";

import { AppLink } from "@/lib/hash-router";
import { BookOpenText, ChevronLeft, Layers, ListChecks, Sigma } from "lucide-react";
import { FormulaSheet } from "@/components/lesson/formula-sheet";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { useProgress } from "@/components/progress/progress-provider";
import { FlashcardDeck } from "@/components/study/flashcard-deck";
import { QuizRunner } from "@/components/study/quiz-runner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lessonKey } from "@/lib/progress-logic";
import type { Flashcard, Formula } from "@/lib/schemas";

export function LessonScreen({
  courseId,
  courseTitle,
  lecturer,
  institution,
  lessonId,
  kicker,
  title,
  homework,
  body,
  cards,
  formulas,
  nextLesson,
}: {
  courseId: string;
  courseTitle: string;
  lecturer: string;
  institution: string;
  lessonId: string;
  kicker: string;
  title: string;
  homework: string;
  body: string;
  cards: Flashcard[];
  formulas: Formula[];
  nextLesson: { id: string; title: string; kicker: string } | null;
}) {
  const { recordLesson, recordLoose } = useProgress();

  return (
    <div className="space-y-5">
      <header>
        <AppLink
          href={`/course/${courseId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary"
        >
          <ChevronLeft className="size-4 rotate-180" aria-hidden />
          {courseTitle}
        </AppLink>
        <p className="mt-3 text-sm font-semibold text-primary">
          {kicker} · {homework}
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {lecturer} · {institution}
        </p>
      </header>

      <Tabs defaultValue="summary">
        <div className="sticky top-14 z-20 -mx-4 border-b bg-background px-4 py-2 md:top-0 md:-mx-8 md:px-8">
          <TabsList className="flex w-full justify-stretch gap-1 bg-muted group-data-horizontal/tabs:h-14 sm:group-data-horizontal/tabs:h-12">
            <TabsTrigger value="summary" className="h-12 min-w-0 flex-1 flex-col gap-0.5 px-1 text-xs sm:h-10 sm:flex-row sm:gap-1 sm:text-sm">
              <BookOpenText className="size-4 shrink-0" aria-hidden />
              סיכום
            </TabsTrigger>
            <TabsTrigger value="formulas" className="h-12 min-w-0 flex-1 flex-col gap-0.5 px-1 text-xs sm:h-10 sm:flex-row sm:gap-1 sm:text-sm">
              <Sigma className="size-4 shrink-0" aria-hidden />
              נוסחאות
            </TabsTrigger>
            <TabsTrigger value="cards" className="h-12 min-w-0 flex-1 flex-col gap-0.5 px-1 text-xs sm:h-10 sm:flex-row sm:gap-1 sm:text-sm">
              <Layers className="size-4 shrink-0" aria-hidden />
              כרטיסיות
            </TabsTrigger>
            <TabsTrigger value="quiz" className="h-12 min-w-0 flex-1 flex-col gap-0.5 px-1 text-xs sm:h-10 sm:flex-row sm:gap-1 sm:text-sm">
              <ListChecks className="size-4 shrink-0" aria-hidden />
              תרגול
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="summary" keepMounted className="pt-4">
          <MarkdownView source={body} />
          {nextLesson ? (
            <AppLink
              href={`/course/${courseId}/lesson/${nextLesson.id}`}
              className="mt-8 flex items-center justify-between rounded-3xl border bg-card p-5 shadow-soft"
            >
              <span>
                <span className="block text-sm text-muted-foreground">השיעור הבא</span>
                <span className="mt-1 block text-lg font-bold">
                  {nextLesson.kicker} · {nextLesson.title}
                </span>
              </span>
              <ChevronLeft className="size-5" aria-hidden />
            </AppLink>
          ) : null}
        </TabsContent>

        <TabsContent value="formulas" keepMounted className="pt-4">
          <FormulaSheet formulas={formulas} />
        </TabsContent>

        <TabsContent value="cards" keepMounted className="pt-4">
          <FlashcardDeck cards={cards} />
        </TabsContent>

        <TabsContent value="quiz" keepMounted className="pt-4">
          <p className="mb-4 text-sm text-muted-foreground">
            10 שאלות בסגנון החוברת: נתונים וחמש טענות, אחת נכונה. בכל תרגול המספרים חדשים.
          </p>
          <QuizRunner
            quizId={`${courseId}/${lessonId}`}
            practice={{ lessonIds: [lessonId], perLesson: 10 }}
            onComplete={(results) => recordLesson(lessonKey(courseId, lessonId), results)}
            onPartial={(results) => recordLoose([{ lessonKey: lessonKey(courseId, lessonId), results }])}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
