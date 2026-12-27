"use client";

import { useMemo, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProgress } from "@/components/progress/progress-provider";
import { isolateMath } from "@/components/study/isolate";
import { looksLikeFormula } from "@/lib/formula";
import type { CardRecord } from "@/lib/progress-logic";
import type { Flashcard } from "@/lib/schemas";
import { orderCards, type CardMode } from "@/lib/study-plan";
import { cn } from "@/lib/utils";

function Face({ text, className }: { text: string; className?: string }) {
  const formula = looksLikeFormula(text);
  return (
    <p
      dir={formula ? "ltr" : undefined}
      className={cn(
        "text-balance text-center text-2xl font-bold leading-snug tracking-tight",
        formula && "text-left font-semibold",
        className,
      )}
    >
      {formula ? text : isolateMath(text)}
    </p>
  );
}

export function FlashcardDeck({ cards: allCards }: { cards: Flashcard[] }) {
  const { recordCard, state } = useProgress();
  const [mode, setMode] = useState<CardMode>("smart");
  // The order is fixed by the records as they were when the round started,
  // so marking a card does not reshuffle the cards still ahead.
  const [frozen, setFrozen] = useState<Record<string, CardRecord> | null>(null);
  const records = frozen ?? state.cards;
  const cards = useMemo(() => orderCards(allCards, records, mode), [allCards, records, mode]);
  const missedCount = useMemo(
    () => allCards.filter((card) => state.cards[card.id] && !state.cards[card.id].known).length,
    [allCards, state.cards],
  );
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);
  const [again, setAgain] = useState(0);
  const [done, setDone] = useState(false);

  const card = cards[index];
  const total = cards.length;
  const progress = total ? Math.round((index / total) * 100) : 0;

  function mark(remembered: boolean) {
    if (!card) return;
    if (!frozen) setFrozen(state.cards);
    recordCard(card.id, remembered);
    if (remembered) setKnown((count) => count + 1);
    else setAgain((count) => count + 1);
    if (index + 1 >= total) {
      setDone(true);
      return;
    }
    setFlipped(false);
    setIndex((current) => current + 1);
  }

  function restart(nextMode: CardMode = mode) {
    // Nothing left to review: another round goes back to the whole deck instead of an empty one.
    setMode(nextMode === "missed" && missedCount === 0 ? "smart" : nextMode);
    setFrozen(null);
    setIndex(0);
    setFlipped(false);
    setKnown(0);
    setAgain(0);
    setDone(false);
  }

  const modePicker = (
    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1" role="group" aria-label="אילו כרטיסים">
      {(
        [
          ["smart", "כל החפיסה"],
          ["missed", `רק מה שלא ידעתי (${missedCount})`],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => restart(value)}
          className={cn(
            "min-h-10 rounded-xl px-2 text-sm font-medium",
            "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            mode === value ? "bg-background shadow-sm" : "text-muted-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (total === 0) {
    return (
      <div className="space-y-4">
        {modePicker}
        <div className="rounded-3xl border bg-card px-6 py-10 text-center shadow-soft">
          <h2 className="text-xl font-bold">אין כרטיסים לחזרה</h2>
          <p className="mt-2 text-muted-foreground">כל כרטיס שתסמנו &quot;עוד לא&quot; יחכה כאן.</p>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="animate-rise rounded-3xl border bg-card px-6 py-10 text-center shadow-soft">
        <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-accent text-primary">
          <Check className="size-7" aria-hidden />
        </div>
        <h2 className="mt-5 text-2xl font-bold">סיימת את החפיסה</h2>
        <p className="mt-2 text-muted-foreground">
          ידעת {known} מתוך {total}. {again > 0 ? `${again} מסומנים לחזרה.` : "החפיסה נקייה."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button type="button" className="h-12 px-5 text-base" onClick={() => restart()}>
            <RotateCcw />
            עוד סיבוב
          </Button>
          {missedCount > 0 && mode !== "missed" ? (
            <Button type="button" variant="outline" className="h-12 px-5 text-base" onClick={() => restart("missed")}>
              רק מה שלא ידעתי ({missedCount})
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (!card) return null;

  return (
    <div className="space-y-4">
      {modePicker}
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          כרטיס {index + 1} מתוך {total}
        </span>
        <span>{card.topic}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full bg-primary transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>

      <div className="flip-scene">
        <button
          type="button"
          className="block w-full rounded-3xl text-start focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={() => setFlipped((value) => !value)}
          aria-pressed={flipped}
          aria-label={flipped ? "הצג את החזית של הכרטיס" : "הפוך כרטיס"}
        >
          <div className={cn("flip-inner min-h-64", flipped && "is-flipped")}>
            <div className="flip-face flex min-h-64 items-center justify-center rounded-3xl border bg-card p-8 shadow-soft">
              <Face text={card.front} />
            </div>
            <div
              className="flip-face flip-back absolute inset-0 flex min-h-64 items-center justify-center rounded-3xl border bg-formula p-8 shadow-soft"
              aria-hidden={!flipped}
            >
              <Face text={card.back} className="text-xl font-semibold" />
            </div>
          </div>
        </button>
      </div>
      <p className="text-center text-sm text-muted-foreground">לחצו על הכרטיס כדי להפוך אותו. כרטיסים שלא ידעתם מופיעים ראשונים.</p>

      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-12 text-base"
          onClick={() => mark(false)}
        >
          עוד לא
        </Button>
        <Button type="button" className="h-12 text-base" onClick={() => mark(true)}>
          <Check />
          ידעתי
        </Button>
      </div>
    </div>
  );
}
