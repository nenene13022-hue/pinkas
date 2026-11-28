"use client";

import { AppLink } from "@/lib/hash-router";
import { useMemo } from "react";
import { BookOpenText, ChevronLeft, Layers, ListChecks } from "lucide-react";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { useProgress } from "@/components/progress/progress-provider";
import { FlashcardDeck } from "@/components/study/flashcard-deck";
import { QuizRunner, type PlayQuestion } from "@/components/study/quiz-runner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { lessonKey } from "@/lib/progress-logic";
import type { Flashcard, Question } from "@/lib/schemas";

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
  questions,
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
  questions: Question[];
  nextLesson: { id: string; title: string; kicker: string } | null;
}) {
  const { recordLesson } = useProgress();
  const playQuestions = useMemo<PlayQuestion[]>(
    () => questions.map((question) => ({ ...question, lessonId })),
    [questions, lessonId],
  );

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
          <TabsList className="grid h-12 w-full grid-cols-3 bg-muted">
            <TabsTrigger value="summary" className="h-10 gap-1.5 text-sm">
              <BookOpenText className="size-4" aria-hidden />
              סיכום
            </TabsTrigger>
            <TabsTrigger value="cards" className="h-10 gap-1.5 text-sm">
              <Layers className="size-4" aria-hidden />
              כרטיסיות
            </TabsTrigger>
            <TabsTrigger value="quiz" className="h-10 gap-1.5 text-sm">
              <ListChecks className="size-4" aria-hidden />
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

        <TabsContent value="cards" keepMounted className="pt-4">
          <FlashcardDeck cards={cards} />
        </TabsContent>

        <TabsContent value="quiz" keepMounted className="pt-4">
          <p className="mb-4 text-sm text-muted-foreground">
            בכל פעם 12 שאלות אחרות: חלק מהמאגר, וחישובים עם מספרים חדשים. שאלות שטעית בהן חוזרות קודם.
          </p>
          <QuizRunner
            quizId={`${courseId}/${lessonId}`}
            questions={playQuestions}
            practice={{ bankPerLesson: 8, generatedCount: 4 }}
            onComplete={(results) => recordLesson(lessonKey(courseId, lessonId), results)}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
