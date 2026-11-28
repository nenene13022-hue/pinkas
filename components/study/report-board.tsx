"use client";

import { useState } from "react";
import { ChevronLeft, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sideTotal, type ReportBoard as Board, type ReportCell } from "@/lib/reports";
import { cn } from "@/lib/utils";

/** Hebrew stays right to left; every run of symbols and figures reads left to right. */
function isolate(text: string) {
  return text.split(/([A-Za-z0-9(−-][A-Za-z0-9.%\s=+×\-−/,()]*[A-Za-z0-9)])/g).map((part, index) =>
    /[A-Za-z0-9]/.test(part) && !/[\u0590-\u05FF]/.test(part) ? (
      <bdi key={index} dir="ltr">
        {part}
      </bdi>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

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
        פתרון בשלושת הדוחות
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {board.accounts.map((account) => (
          <div key={account.title} className="rounded-xl border bg-card">
            <p className="border-b px-2 py-1.5 text-center text-sm font-semibold">{account.title}</p>
            <div className="grid grid-cols-2 divide-x divide-x-reverse">
              <ul className="space-y-0.5 p-1">
                {account.right.map((cell) => (
                  <Cell key={cell.symbol + cell.label} cell={cell} />
                ))}
              </ul>
              <ul className="space-y-0.5 p-1">
                {account.left.map((cell) => (
                  <Cell key={cell.symbol + cell.label} cell={cell} />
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
            {index + 1}. {isolate(text)}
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
        <p className="text-xs text-muted-foreground">בכל דוח צד ימין שווה לצד שמאל.</p>
      )}
    </div>
  );
}
