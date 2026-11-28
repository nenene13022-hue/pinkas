import type { Formula } from "@/lib/schemas";

export function FormulaSheet({ formulas }: { formulas: Formula[] }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        הדף שמרכז את הנוסחאות של השיעור. בחוברת ובשיעור מופיעות שתי כתיבות שקולות לדוחות, והן רשומות כאן יחד.
      </p>
      <ol className="space-y-3">
        {formulas.map((formula, index) => (
          <li key={formula.id} className="rounded-3xl border bg-card p-4 shadow-soft">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-bold">{formula.title}</h2>
              <span className="text-sm font-semibold text-primary">{index + 1}</span>
            </div>
            <p
              dir="ltr"
              className="mt-3 rounded-2xl bg-formula px-3 py-3 text-center text-base font-semibold leading-relaxed"
            >
              {formula.expression}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{formula.note}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
