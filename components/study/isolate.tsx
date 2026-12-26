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
    parts.push(text.slice(last, match.index + start));
    parts.push(
      <bdi key={match.index} dir="ltr" className="inline-block">
        {text.slice(match.index + start, match.index + end)}
      </bdi>,
    );
    last = match.index + end;
  }
  parts.push(text.slice(last));
  return parts;
}
