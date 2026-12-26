"use client";

import { useState } from "react";
import { ChevronLeft, ListChecks } from "lucide-react";
import { isolateMath } from "@/components/study/isolate";
import { Button } from "@/components/ui/button";
import { sideTotal, type ReportBoard as Board, type ReportCell } from "@/lib/reports";
import { cn } from "@/lib/utils";

function figure(value: number) {
  const text = new Intl.NumberFormat("en-US").format(Math.abs(value));
  return value < 0 ? `(${text}-)` : text;
}

/**
 * The three reports as drawn on the board. Given figures show at once; each
 * unknown fills in at its step, with the sentence that finds it.
 */
export function ReportBoard({ board, open = false }: { board: Board; open?: boolean }) {
  const [step, setStep] = useState(open ? board.steps.length : 0);
  const done = step >= board.steps.length;

  const Cell = ({ cell }: { cell: ReportCell }) => {
    const shown = !cell.step || cell.step <= step;
    const fresh = cell.step === step;
    return (
      <li className={cn("flex items-baseline justify-between gap-2 rounded-lg px-2 py-1", fresh && "bg-primary/10 font-bold")}>
        <span className="min-w-0 text-sm">
          {cell.label} <bdi dir="ltr" className="text-xs text-muted-foreground">{cell.symbol}</bdi>
        </span>
        <span dir="ltr" className={cn("shrink-0 tabular-nums", !shown && "text-muted-foreground")}>
          {shown ? figure(cell.value) : "?"}
        </span>
      </li>
    );
  };

  return (
    <div className="space-y-3 rounded-2xl border bg-background p-3">
      <p className="flex items-center gap-1.5 text-sm font-bold">
        <ListChecks className="size-4 text-primary" aria-hidden />
        {board.title ?? "פתרון בשלושת הדוחות"}
      </p>
      <div className={cn("grid gap-2", board.accounts.length > 1 && "sm:grid-cols-3")}>
        {board.accounts.map((account) => (
          <div key={account.title} className="rounded-xl border bg-card">
            <p className="border-b px-2 py-1.5 text-center text-sm font-semibold">{account.title}</p>
            {board.sides ? (
              <div className="grid grid-cols-2 divide-x divide-x-reverse border-b text-center text-xs font-semibold text-muted-foreground">
                <p className="py-1">{board.sides[0]}</p>
                <p className="py-1">{board.sides[1]}</p>
              </div>
            ) : null}
            <div className="grid grid-cols-2 divide-x divide-x-reverse">
              <ul className="space-y-0.5 p-1">
                {account.right.map((cell, index) => (
                  <Cell key={index} cell={cell} />
                ))}
              </ul>
              <ul className="space-y-0.5 p-1">
                {account.left.map((cell, index) => (
                  <Cell key={index} cell={cell} />
                ))}
              </ul>
            </div>
            {done ? (
              <p className="border-t px-2 py-1 text-center text-xs text-muted-foreground" dir="ltr">
                {figure(sideTotal(account.right))} = {figure(sideTotal(account.left))}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      <ol className="space-y-1 text-sm">
        {board.steps.slice(0, step).map((text, index) => (
          <li key={index} className={cn(index + 1 === step && "font-semibold")}>
            {index + 1}. {isolateMath(text)}
          </li>
        ))}
      </ol>
      {!done ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="h-11" onClick={() => setStep((value) => value + 1)}>
            {step === 0 ? "מאיפה מתחילים?" : "הצעד הבא"}
            <ChevronLeft />
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => setStep(board.steps.length)}>
            להציג הכל
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">{board.note ?? "בכל דוח צד ימין שווה לצד שמאל."}</p>
      )}
    </div>
  );
}
