export const STORAGE_KEY = "pinkas-progress-v1";

export type AnswerRecord = {
  correct: boolean;
  selectedIndex: number;
  at: string;
};

export type LessonRecord = {
  attempts: number;
  lastScore: number | null;
  bestScore: number | null;
  lastCompletedAt?: string;
  questions: Record<string, AnswerRecord>;
};

export type CardRecord = {
  known: boolean;
  misses: number;
  at: string;
};

export type CourseQuizRecord = {
  attempts: number;
  lastScore: number;
  bestScore: number;
  lastCompletedAt: string;
};

export type ProgressState = {
  version: 1;
  lessons: Record<string, LessonRecord>;
  cards: Record<string, CardRecord>;
  courses: Record<string, CourseQuizRecord>;
  studyDays: string[];
  /** Questions answered on the last study day, repeats included. */
  answered?: { day: string; count: number };
};

export type GradedAnswer = {
  id: string;
  correct: boolean;
  selectedIndex: number;
};

export type TopicRef = {
  id: string;
  topic: string;
  lessonKey: string;
  lessonTitle: string;
};

export function lessonKey(courseId: string, lessonId: string) {
  return `${courseId}/${lessonId}`;
}

export function emptyProgress(): ProgressState {
  return { version: 1, lessons: {}, cards: {}, courses: {}, studyDays: [] };
}

export function parseProgress(raw: string | null): ProgressState {
  if (!raw) return emptyProgress();
  try {
    const data = JSON.parse(raw) as Partial<ProgressState>;
    if (data.version !== 1 || !data.lessons || !data.cards) return emptyProgress();
    return {
      version: 1,
      lessons: data.lessons,
      cards: data.cards,
      courses: data.courses ?? {},
      studyDays: Array.isArray(data.studyDays) ? data.studyDays : [],
      ...(data.answered && typeof data.answered.count === "number" ? { answered: data.answered } : {}),
    };
  } catch {
    return emptyProgress();
  }
}

export function todayISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function scorePercent(correct: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

function withStudyDay(state: ProgressState, day = todayISO()): ProgressState {
  if (state.studyDays.includes(day)) return state;
  return { ...state, studyDays: [...state.studyDays, day] };
}

/** Adds the questions really answered: an exam question left blank does not count. */
function withAnswered(state: ProgressState, results: GradedAnswer[], at: string): ProgressState {
  const day = todayISO(new Date(at));
  const count = results.filter((result) => result.selectedIndex >= 0).length;
  // Answers saved today before this counter existed are counted once each.
  const before = state.answered?.day === day ? state.answered.count : answeredTemplates(state, day);
  return { ...state, answered: { day, count: before + count } };
}

export function answeredTemplates(state: ProgressState, day: string) {
  return Object.values(state.lessons)
    .flatMap((lesson) => Object.values(lesson.questions))
    .filter((record) => todayISO(new Date(record.at)) === day).length;
}

function blankLesson(): LessonRecord {
  return { attempts: 0, lastScore: null, bestScore: null, questions: {} };
}

function writeAnswers(
  lessons: Record<string, LessonRecord>,
  key: string,
  results: GradedAnswer[],
  at: string,
) {
  const prev = lessons[key] ?? blankLesson();
  const questions = { ...prev.questions };
  for (const result of results) {
    questions[result.id] = {
      correct: result.correct,
      selectedIndex: result.selectedIndex,
      at,
    };
  }
  lessons[key] = { ...prev, questions };
}

export function applyLessonQuiz(
  state: ProgressState,
  key: string,
  results: GradedAnswer[],
  at: string,
): ProgressState {
  const lessons = { ...state.lessons };
  writeAnswers(lessons, key, results, at);
  const prev = lessons[key] ?? blankLesson();
  const pct = scorePercent(
    results.filter((result) => result.correct).length,
    results.length,
  );
  lessons[key] = {
    ...prev,
    attempts: prev.attempts + 1,
    lastScore: pct,
    bestScore: Math.max(prev.bestScore ?? 0, pct),
    lastCompletedAt: at,
  };
  return withStudyDay({ ...withAnswered(state, results, at), lessons });
}

export function applyLooseAnswers(
  state: ProgressState,
  groups: { lessonKey: string; results: GradedAnswer[] }[],
  at: string,
): ProgressState {
  const lessons = { ...state.lessons };
  for (const group of groups) {
    writeAnswers(lessons, group.lessonKey, group.results, at);
  }
  return withStudyDay({ ...withAnswered(state, groups.flatMap((group) => group.results), at), lessons });
}

export function applyMixedQuiz(
  state: ProgressState,
  courseId: string,
  groups: { lessonKey: string; results: GradedAnswer[] }[],
  correct: number,
  total: number,
  at: string,
): ProgressState {
  const next = applyLooseAnswers(state, groups, at);
  const pct = scorePercent(correct, total);
  const prev = next.courses[courseId];
  return {
    ...next,
    courses: {
      ...next.courses,
      [courseId]: {
        attempts: (prev?.attempts ?? 0) + 1,
        lastScore: pct,
        bestScore: Math.max(prev?.bestScore ?? 0, pct),
        lastCompletedAt: at,
      },
    },
  };
}

export function applyCard(
  state: ProgressState,
  cardId: string,
  known: boolean,
  at: string,
): ProgressState {
  const prev = state.cards[cardId];
  return withStudyDay({
    ...state,
    cards: {
      ...state.cards,
      [cardId]: {
        known,
        misses: (prev?.misses ?? 0) + (known ? 0 : 1),
        at,
      },
    },
  });
}

export function mistakeIds(state: ProgressState) {
  const ids: string[] = [];
  for (const lesson of Object.values(state.lessons)) {
    for (const [id, record] of Object.entries(lesson.questions)) {
      if (!record.correct) ids.push(id);
    }
  }
  return ids;
}

export function weakTopics(state: ProgressState, questions: TopicRef[], cards: TopicRef[]) {
  const map = new Map<string, { topic: string; count: number; lessonTitle: string }>();
  const bump = (topic: string, lessonTitle: string) => {
    const current = map.get(topic);
    if (current) current.count += 1;
    else map.set(topic, { topic, count: 1, lessonTitle });
  };

  for (const question of questions) {
    const record = state.lessons[question.lessonKey]?.questions[question.id];
    if (record && !record.correct) bump(question.topic, question.lessonTitle);
  }
  for (const card of cards) {
    const record = state.cards[card.id];
    if (record && !record.known) bump(card.topic, card.lessonTitle);
  }

  return [...map.values()].sort(
    (a, b) => b.count - a.count || a.topic.localeCompare(b.topic, "he"),
  );
}

export function lessonStats(state: ProgressState, key: string) {
  const record = state.lessons[key];
  const answered = record ? Object.keys(record.questions).length : 0;
  const missed = record
    ? Object.values(record.questions).filter((item) => !item.correct).length
    : 0;
  return {
    attempts: record?.attempts ?? 0,
    lastScore: record?.lastScore ?? null,
    bestScore: record?.bestScore ?? null,
    answered,
    missed,
  };
}

/** Groups graded answers by lesson, for applyLooseAnswers and applyMixedQuiz. */
export function groupByLesson<T extends GradedAnswer>(
  results: readonly T[],
  keyOf: (result: T) => string | null,
) {
  const groups = new Map<string, GradedAnswer[]>();
  for (const result of results) {
    const key = keyOf(result);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push({ id: result.id, correct: result.correct, selectedIndex: result.selectedIndex });
    groups.set(key, list);
  }
  return [...groups.entries()].map(([lessonKey, list]) => ({ lessonKey, results: list }));
}

/**
 * Hides answers to questions that no longer exist (an older question bank),
 * so mistake counts and weak topics only reflect questions that can be practised.
 * Scores and attempts stay as they were.
 */
export function withoutStale(state: ProgressState, live: ReadonlySet<string>): ProgressState {
  const lessons: Record<string, LessonRecord> = {};
  for (const [key, record] of Object.entries(state.lessons)) {
    const questions = Object.fromEntries(Object.entries(record.questions).filter(([id]) => live.has(id)));
    lessons[key] = { ...record, questions };
  }
  return { ...state, lessons };
}
