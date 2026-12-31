import type { ReactNode } from "react";

/** Figures, symbols and operators; a comma or a point counts only inside a number. */
const RUN = /(?:[A-Za-z0-9Δ*÷×+−\-=%/()'↑↓→≈\u2066\u2069\s]|[.,](?=\d))+/g;

/** An equation as a whole, without the operators and brackets that belong to the Hebrew around it. */
function core(run: string) {
  let start = run.length - run.replace(/^(?:\s|[=+×÷−/)](?=\s)|-|\))+/, "").length;
  let end = run.replace(/[\s=+×÷−\-/(]+$/, "").length;
  const count = (text: string, sign: string) => text.split(sign).length - 1;
  let text = run.slice(start, end);
  while (text.endsWith(")") && count(text, ")") > count(text, "(")) text = run.slice(start, --end).trimEnd();
  while (text.startsWith("(") && count(text, "(") > count(text, ")")) text = run.slice(++start, end);
  return { start, end: start + text.length };
}

/** Hebrew stays right to left; every equation inside it reads left to right, on one line if it fits. */
export function isolateMath(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(RUN)) {
    const { start, end } = core(match[0]);
    if (start >= end || !/[A-Za-z0-9]/.test(match[0].slice(start, end))) continue;
    const equation = text.slice(match.index + start, match.index + end);
    let before = text.slice(last, match.index + start);
    // "label = 2 × 3 = 6" would read as "label = 6 = …" from the right, so the label ends with a colon.
    if (equation.includes("=")) before = before.replace(/(?<=[\u0590-\u05FF]["')]?)\s*=\s*$/, ": ");
    // The bracket before an equation and the punctuation after it never move to another line.
    const open = /\($/.exec(before)?.[0] ?? "";
    const close = /^[).,:;]+/.exec(text.slice(match.index + end))?.[0] ?? "";
    parts.push(before.slice(0, before.length - open.length));
    parts.push(
      <span key={match.index} className="whitespace-nowrap">
        {open}
        <bdi dir="ltr" className="inline-block whitespace-normal">
          {equation}
        </bdi>
        {close}
      </span>,
    );
    last = match.index + end + close.length;
  }
  parts.push(text.slice(last));
  return parts;
}
