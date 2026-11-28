"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import {
  STORAGE_KEY,
  applyCard,
  applyLessonQuiz,
  applyLooseAnswers,
  applyMixedQuiz,
  emptyProgress,
  parseProgress,
  withoutStale,
  type GradedAnswer,
  type ProgressState,
} from "@/lib/progress-logic";
import { liveQuestionIds } from "@/lib/quiz-generate";

type ProgressApi = {
  state: ProgressState;
  recordLesson: (key: string, results: GradedAnswer[]) => void;
  recordLoose: (groups: { lessonKey: string; results: GradedAnswer[] }[]) => void;
  recordMixed: (
    courseId: string,
    groups: { lessonKey: string; results: GradedAnswer[] }[],
    correct: number,
    total: number,
  ) => void;
  recordCard: (cardId: string, known: boolean) => void;
  reset: () => void;
};

const LIVE_IDS = liveQuestionIds();

const ProgressContext = createContext<ProgressApi | null>(null);
const listeners = new Set<() => void>();
let memoryOverride: string | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot() {
  if (memoryOverride !== null) return memoryOverride;
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getServerSnapshot() {
  return "";
}

function commit(next: ProgressState) {
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(STORAGE_KEY, raw);
    memoryOverride = null;
  } catch {
    memoryOverride = raw;
  }
  emit();
}

function currentState() {
  return parseProgress(getSnapshot() || null);
}

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const state = useMemo(() => withoutStale(parseProgress(raw || null), LIVE_IDS), [raw]);

  const recordLesson = useCallback((key: string, results: GradedAnswer[]) => {
    commit(applyLessonQuiz(currentState(), key, results, new Date().toISOString()));
  }, []);

  const recordLoose = useCallback((groups: { lessonKey: string; results: GradedAnswer[] }[]) => {
    commit(applyLooseAnswers(currentState(), groups, new Date().toISOString()));
  }, []);

  const recordMixed = useCallback(
    (
      courseId: string,
      groups: { lessonKey: string; results: GradedAnswer[] }[],
      correct: number,
      total: number,
    ) => {
      commit(applyMixedQuiz(currentState(), courseId, groups, correct, total, new Date().toISOString()));
    },
    [],
  );

  const recordCard = useCallback((cardId: string, known: boolean) => {
    commit(applyCard(currentState(), cardId, known, new Date().toISOString()));
  }, []);

  const reset = useCallback(() => {
    commit(emptyProgress());
  }, []);

  const api = useMemo<ProgressApi>(
    () => ({ state, recordLesson, recordLoose, recordMixed, recordCard, reset }),
    [state, recordLesson, recordLoose, recordMixed, recordCard, reset],
  );

  return <ProgressContext.Provider value={api}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const value = useContext(ProgressContext);
  if (!value) throw new Error("useProgress must be used inside ProgressProvider");
  return value;
}
