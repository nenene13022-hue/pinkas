"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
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
import { clearProgress } from "@/lib/backup";
import { parseSeen, SEEN_KEY, seenWithoutStale } from "@/lib/quiz-history";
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

/** Removes answers to questions the site no longer has, so backups stay clean. */
function dropStale(live: ReadonlySet<string>) {
  try {
    const progress = localStorage.getItem(STORAGE_KEY);
    if (progress) {
      const clean = JSON.stringify(withoutStale(parseProgress(progress), live));
      if (clean !== JSON.stringify(parseProgress(progress))) commit(JSON.parse(clean) as ProgressState);
    }
    const seen = localStorage.getItem(SEEN_KEY);
    if (seen) {
      const clean = JSON.stringify(seenWithoutStale(parseSeen(seen), live));
      if (clean !== seen) localStorage.setItem(SEEN_KEY, clean);
    }
  } catch {
    // Stale answers are hidden anyway; this only tidies what is stored.
  }
}

function currentState() {
  return parseProgress(getSnapshot() || null);
}

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const state = useMemo(() => withoutStale(parseProgress(raw || null), LIVE_IDS), [raw]);

  useEffect(() => dropStale(LIVE_IDS), []);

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
    try {
      clearProgress(localStorage);
    } catch {
      // Nothing was saved, so there is nothing to clear.
    }
    commit(emptyProgress());
    // The score chart and the repeated mistakes read their own keys.
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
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
