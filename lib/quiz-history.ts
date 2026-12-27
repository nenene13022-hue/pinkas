import type { SeenInfo } from "./quiz-session.ts";

export const SEEN_KEY = "pinkas-quiz-seen-v1";

export type SeenState = {
  version: 1;
  items: Record<string, SeenInfo>;
};

export function emptySeen(): SeenState {
  return { version: 1, items: {} };
}

export function parseSeen(raw: string | null): SeenState {
  if (!raw) return emptySeen();
  try {
    const data = JSON.parse(raw) as Partial<SeenState>;
    if (data.version !== 1 || !data.items || typeof data.items !== "object") return emptySeen();
    return { version: 1, items: data.items };
  } catch {
    return emptySeen();
  }
}

export function markShown(state: SeenState, id: string, at: string): SeenState {
  if (state.items[id]) return state;
  return { version: 1, items: { ...state.items, [id]: { at, correct: null } } };
}

export function markAnswered(state: SeenState, id: string, correct: boolean, at: string): SeenState {
  return { version: 1, items: { ...state.items, [id]: { at, correct } } };
}

export function seenWithoutStale(state: SeenState, live: ReadonlySet<string>): SeenState {
  return { version: 1, items: Object.fromEntries(Object.entries(state.items).filter(([id]) => live.has(id))) };
}
