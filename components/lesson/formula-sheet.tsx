import { isolateMath } from "@/components/study/isolate";
import type { Formula } from "@/lib/schemas";

const LETTERS: [string, string][] = [
  ["Y", "תוצר לאומי נקי"],
  ["C", "צריכה פרטית"],
  ["G", "צריכה ציבורית"],
  ["I", "השקעה נקייה במשק"],
  ["IM", "יבוא"],
  ["EX / X", "יצוא"],
  ["IM − EX", "עודף יבוא"],
  ["SP / Sp", "חיסכון אישי"],
  ["SB / Sb", "חיסכון עסקי (רווחים שלא חולקו)"],
  ["SG", "חיסכון ציבורי"],
  ["TN / Tn", "מסים נטו"],
  ["BD", "גירעון בתקציב"],
  ["YD / Yd", "הכנסה פנויה"],
  ["APC", "נטייה ממוצעת לצרוך = C / Yd"],
  ["APS", "נטייה ממוצעת לחסוך = Sp / Yd"],
  ["MPC", "נטייה שולית לצרוך = ΔC / ΔYd"],
  ["MPS", "נטייה שולית לחסוך = ΔSp / ΔYd"],
  ["MPI", "נטייה שולית להשקיע"],
  ["MPM", "נטייה שולית לייבא"],
  ["MPE", "נטייה שולית להוציא"],
  ["k", "המכפיל = 1 ÷ (1 − MPE)"],
  ["t", "שיעור המס היחסי"],
  ["R", "יחס הרזרבה"],
  ["r", "שער הריבית"],
  ["E", "שער החליפין (מחיר הדולר בשקלים)"],
  ["CF", "תנועות הון לישראל"],
  ["m", "כמות הכסף"],
  ["P", "רמת המחירים"],
  ["m / P", "היצע הכסף הריאלי"],
  ["Ld", "הביקוש לכסף נזיל"],
  ["AD", "הביקוש המצרפי"],
  ["Y*", "תוצר שיווי המשקל"],
  ["Δ", "השינוי (כמה עלה או ירד)"],
];

const hebrew = /[֐-׿]/;

export function FormulaSheet({ formulas }: { formulas: Formula[] }) {
  return (
    <div className="space-y-3">
      <details className="rounded-3xl border bg-card p-4 shadow-soft">
        <summary className="cursor-pointer font-bold">מה פירוש האותיות?</summary>
        <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          {LETTERS.map(([symbol, meaning]) => (
            <div key={symbol} className="contents">
              <dt dir="ltr" className="text-left font-semibold">
                {symbol}
              </dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </details>
      <ol className="space-y-3">
        {formulas.map((formula, index) => (
          <li key={formula.id} className="rounded-3xl border bg-card p-4 shadow-soft">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base font-bold">{formula.title}</h2>
              <span className="text-sm font-semibold text-primary">{index + 1}</span>
            </div>
            <p
              dir={hebrew.test(formula.expression) ? "rtl" : "ltr"}
              className="mt-3 rounded-2xl bg-formula px-3 py-3 text-center text-base font-semibold leading-relaxed"
            >
              {hebrew.test(formula.expression) ? isolateMath(formula.expression) : formula.expression}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{isolateMath(formula.note)}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
