import assert from "node:assert/strict";
import test from "node:test";
import { generateOne, NONE_TEXTS } from "../lib/quiz-generate.ts";
import { mulberry32 } from "../lib/rng.ts";

/* Independent checks: every figure is recomputed from the question's own words. */

const SEEDS = 400;
const LESSON = "balance-of-payments";
const num = (text: string) => Number(text.replaceAll(",", ""));
const draw = (id: string, seed: number, lesson = LESSON) => generateOne(lesson, id, mulberry32(seed))!;

/** label → [counts in goods, counts in current, sign], as in the lecture's table. */
const LINES: [string, "goods" | "grants" | "capital", 1 | -1][] = [
  ["יבוא סחורות ושירותים", "goods", -1],
  ["יצוא סחורות ושירותים", "goods", 1],
  ["תשלומי ריבית על הלוואות מחו\"ל", "goods", -1],
  ["תשלומי ריבית ודיבידנד לתושבי חו\"ל", "goods", -1],
  ["תקבולי ריבית על פיקדונות בחו\"ל", "goods", 1],
  ["רווחים של פירמות ישראליות מהשקעותיהן בחו\"ל", "goods", 1],
  ["עודף יבוא", "goods", -1],
  ["עודף יצוא", "goods", 1],
  ["העברות חד־צדדיות שהתקבלו", "grants", 1],
  ["העברות חד־צדדיות שהעביר המשק לחו\"ל", "grants", -1],
  ["העברות חד־צדדיות שהתקבלו נטו", "grants", 1],
  ["העברות חד־צדדיות שניתנו נטו", "grants", -1],
  ["הלוואות שהתקבלו מחו\"ל", "capital", 1],
  ["פירעון הלוואות שהתקבלו בעבר מחו\"ל", "capital", -1],
  ["הלוואות שנתן המשק לזרים", "capital", -1],
  ["החזר הלוואות שנתן המשק לזרים בעבר", "capital", 1],
  ["הלוואות שהתקבלו נטו", "capital", 1],
  ["הלוואות שניתנו נטו", "capital", -1],
  ["השקעות של זרים במשק", "capital", 1],
  ["פיקדונות של תושבי המשק בחו\"ל", "capital", -1],
  ["השקעות של תושבי המשק בחו\"ל", "capital", -1],
  ["השקעות של זרים בארץ נטו", "capital", 1],
  ["השקעות של המשק בחו\"ל נטו", "capital", -1],
  ["הלוואות נטו לטווח קצר שהתקבלו", "capital", 1],
  ["הלוואות לטווח ארוך שנפרעו על ידי המדינה", "capital", -1],
  ["השקעות ישירות של פירמות זרות", "capital", 1],
];

function totalsFrom(prompt: string) {
  const t = { goods: 0, grants: 0, capital: 0 };
  const data = prompt.slice(prompt.indexOf("דולרים")).split(/\.\s/)[0];
  let found = 0;
  for (const [, label, value] of data.matchAll(/(?:^|: |, )([^:,]+): ([\d,]*\d)/g)) {
    const line = LINES.find(([name]) => name === label.trim());
    assert.ok(line, `unknown line "${label}" in ${prompt}`);
    t[line[1]] += line[2] * num(value);
    found += 1;
  }
  assert.ok(found >= 3, prompt);
  return { goods: t.goods, current: t.goods + t.grants, reserves: t.goods + t.grants + t.capital };
}

/** Every claim about a total inside a text, with whether it holds. */
function claims(text: string, t: { goods: number; current: number; reserves: number }) {
  const out: boolean[] = [];
  const signed = (word: string, value: string) => (["עודף", "גדלו"].includes(word) ? 1 : -1) * num(value);
  for (const [, name, word, value] of text.matchAll(/(חשבון הסחורות והשירותים|החשבון השוטף) מצוי ב(עודף|גירעון) של ([\d,]*\d)/g))
    out.push((name === "החשבון השוטף" ? t.current : t.goods) === signed(word, value));
  for (const [, name] of text.matchAll(/(חשבון הסחורות והשירותים|החשבון השוטף) מאוזן/g)) out.push((name === "החשבון השוטף" ? t.current : t.goods) === 0);
  for (const [, word, value] of text.matchAll(/עודף ה(יצוא|יבוא) של סחורות ושירותים עמד על ([\d,]*\d)/g)) out.push(t.goods === (word === "יצוא" ? 1 : -1) * num(value));
  for (const [, word, value] of text.matchAll(/יתרות המט"ח (גדלו|קטנו) ב־([\d,]*\d)/g)) out.push(t.reserves === signed(word, value));
  if (text.includes("יתרות המט\"ח לא השתנו")) out.push(t.reserves === 0);
  return out;
}

for (const id of ["l6-complete", "l6-net", "l6-net-reserves"]) {
  test(`${id}: exactly the marked choice holds when the data is recomputed`, () => {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const q = draw(id, seed);
      const t = totalsFrom(q.prompt);
      q.choices.forEach((choice, i) => {
        if (NONE_TEXTS.includes(choice) || choice.startsWith("לא ניתן")) return;
        const parts = claims(choice, t);
        assert.ok(parts.length >= 1, choice);
        assert.equal(parts.every(Boolean), i === q.answer, `${q.prompt}\n${choice}`);
      });
    }
  });
}

test("l6-unknown: the answer balances the prompt", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const q = draw("l6-unknown", seed);
    const [, dir, value] = q.prompt.match(/יתרות המט"ח (גדלו|ירדו) ב־([\d,]*\d)/)!;
    const x = num(q.choices[q.answer]);
    const known = totalsFrom(q.prompt).reserves;
    assert.equal(known + (q.prompt.includes("עמד היבוא") ? -x : x), (dir === "גדלו" ? 1 : -1) * num(value), q.prompt);
  }
});

test("l6-missing and l6-recorded: only the marked choice closes both the current account and the balance", () => {
  const effect: [RegExp, number, number][] = [
    [/(?:מענקים שהתקבלו|תקבולי ריבית מחו"ל),? בסך ([\d,]*\d)/, 1, 1],
    [/(?:מענקים שניתנו|תשלומי ריבית לחו"ל),? בסך ([\d,]*\d)/, -1, -1],
    [/השקעות של תושבי חו"ל (?:במשק|בארץ),? בסך ([\d,]*\d)/, 0, 1],
    [/השקעות של (?:תושבי )?המשק בחו"ל,? בסך ([\d,]*\d)/, 0, -1],
  ];
  for (const id of ["l6-missing", "l6-recorded"]) {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const q = draw(id, seed);
      const t = totalsFrom(q.prompt);
      const [, kind, cur] = q.prompt.match(/בחשבון השוטף (?:יש|קיים) (עודף|גירעון) של ([\d,]*\d)/)!;
      const [, dir, res] = q.prompt.match(/יתרות המט"ח (גדלו|קטנו) ב־([\d,]*\d)/)!;
      const current = (kind === "עודף" ? 1 : -1) * num(cur);
      const reserves = (dir === "גדלו" ? 1 : -1) * num(res);
      q.choices.forEach((choice, i) => {
        let c = t.current;
        let all = t.reserves;
        for (const [re, dc, da] of effect) {
          const m = choice.match(re);
          if (m) [c, all] = [c + dc * num(m[1]), all + da * num(m[1])];
        }
        assert.equal(c === current && all === reserves, i === q.answer, `${q.prompt}\n${choice}`);
      });
    }
  }
});

test("l6-roman: the marked subset is exactly the set of claims that hold", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const q = draw("l6-roman", seed);
    const [intro, rest] = q.prompt.split("לפניך שלוש טענות:\n");
    // Deals are prose, so their totals are read from the board; lists are recomputed.
    const cells = q.reports!.accounts[0];
    const sum = (side: typeof cells.left, names: RegExp) => side.filter((c) => names.test(c.label)).reduce((s, c) => s + c.value, 0);
    const goods = sum(cells.left, /^יצוא/) - sum(cells.right, /^יבוא/);
    const current = goods + sum(cells.left, /^מענקים/) - sum(cells.right, /^מענקים/);
    const board = { goods, current, reserves: cells.right.at(-1)!.value };
    if (intro.startsWith("להלן נתונים")) assert.deepEqual(totalsFrom(intro), board);
    const holds = [...rest.matchAll(/(I{1,3})\. ([^.]+)\./g)].filter(([, , text]) => claims(text, board).every(Boolean)).map(([, name]) => name);
    const right = q.choices[q.answer];
    const said = right.startsWith("כל") ? ["I", "II", "III"] : [...right.matchAll(/I{1,3}/g)].map((m) => m[0]);
    assert.deepEqual(said, holds, `${q.prompt}\n${right}`);
  }
});

/** The deals of exercise 6 and the class examples, with the result written in the notes. */
test("l6-affects: known deals are judged as in class", () => {
  const known: [RegExp, boolean][] = [
    [/תיירים שהגיעו לארץ/, true],
    [/חברה ישראלית נמכרה/, false],
    [/ציוד רפואי בשווי .* ללא תמורה/, false],
    [/כמענק, מערכת הגנה/, false],
    [/^יובאו/, true],
    [/צוללות/, true],
    [/רכש.* מניות/, false],
    [/משקיעי נדל"ן ישראלים לקחו הלוואה/, false],
    [/בתוספת ריבית/, true],
  ];
  let checked = 0;
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const q = draw("l6-affects", seed);
    if (!q.prompt.includes("בחשבון השוטף")) continue;
    const right = q.choices[q.answer];
    const body = q.prompt.slice(q.prompt.indexOf("I. "), q.prompt.indexOf("\nאילו מן"));
    const deals = body.split(/(?:^|\n)(?:IV|III|II|I)\. /).filter(Boolean);
    assert.equal(deals.length, 4, body);
    const named = [...right.matchAll(/IV|I{1,3}/g)].map((m) => m[0]);
    deals.forEach((deal, i) => {
      const rule = known.find(([re]) => re.test(deal));
      if (!rule) return;
      checked += 1;
      assert.equal(named.includes(["I", "II", "III", "IV"][i]), rule[1], `${deal}\n${right}`);
    });
  }
  assert.ok(checked > 300, String(checked));
});

test("summary 3, question 1: consumption, output and public spending from the prompt", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const q = draw("l1-summary-undistributed", seed, "national-accounts");
    const d = new Map([...q.prompt.matchAll(/(?:: |, )([^:,\d]+): ([\d,]*\d)/g)].map(([, k, v]) => [k.trim(), num(v)]));
    const get = (k: string) => d.get(k) ?? 0;
    const sg = get("עודף בתקציב הממשלה") - get("גירעון בתקציב הממשלה");
    const sb = get("ההשקעה של המשק") - get("החיסכון האישי") - sg;
    const y = get("תשלומי שכר") + get("רנטות וריביות") + get("דיבידנד") + get("מס חברות") + sb;
    const tn = get("מס הכנסה") + get("מס חברות") - get("תשלומי העברה");
    const want = q.prompt.includes("הצריכה הפרטית היא") ? y - tn - sb - get("החיסכון האישי") : q.prompt.includes("התוצר הלאומי הוא") ? y : tn - sg;
    assert.equal(num(q.choices[q.answer]), want, q.prompt);
  }
});

test("summary 3, questions 2–3: changes recomputed from the prompt", () => {
  const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
  const check = (choices: string[], answer: number, facts: Record<string, number>, prompt: string) =>
    choices.forEach((choice, i) => {
      if (NONE_TEXTS.includes(choice) || choice.startsWith("לא ניתן")) return;
      const parts = Object.entries(facts).flatMap(([name, value]) => {
        const m = choice.match(new RegExp(`${name} (?:(יגדל|תגדל|יגדלו|יקטן|תקטן|יקטנו) ב־([\\d,.]*\\d)|(?:לא (?:ישתנה|תשתנה|ישתנו)))`));
        return m ? [near(m[1] ? (/גדל/.test(m[1]) ? 1 : -1) * num(m[2]) : 0, value)] : [];
      });
      assert.ok(parts.length >= 2, choice);
      assert.equal(parts.every(Boolean), i === answer, `${prompt}\n${choice}`);
    });
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const a = draw("l4-summary-open-balanced", seed, "open-banks");
    const [mpc, mpi, mpm] = [...a.prompt.matchAll(/היא (0\.\d+)/g)].map((m) => Number(m[1]));
    const x = num(a.prompt.match(/ב־([\d,]*\d) מיליון/)![1]);
    const dy = (x * (1 - mpc)) / (1 - mpc - mpi + mpm);
    const dc = mpc * (dy - x);
    check(a.choices, a.answer, { "התוצר הלאומי": dy, "הצריכה הפרטית": dc, "ההשקעה המקומית": mpi * dy, "היבוא": mpm * dy, "החיסכון האישי": dy - x - dc, "הגירעון בתקציב": 0 }, a.prompt);

    const b = draw("l4-summary-bank", seed, "open-banks");
    const loans = num(b.prompt.match(/הלוואות שנתנו הבנקים ([\d,]*\d)/)![1]);
    const deposits = num(b.prompt.match(/פקדונות עו"ש ([\d,]*\d)/)![1]);
    const s = (b.prompt.includes("רוכש") ? 1 : -1) * num(b.prompt.match(/ממשלתיות ב־([\d,]*\d)/)![1]);
    const dDep = (s * deposits) / (deposits - loans);
    check(b.choices, b.answer, { "ההלוואות": dDep - s, "פקדונות העו\"ש": dDep, "כמות הכסף": dDep, "בסיס הכסף": s, "המזומן שבידי הציבור": 0 }, b.prompt);
  }
});

test("summary 3, questions 4–5: every claim matches the lecture's table", () => {
  // Y, r, C, I, P
  const table: Record<string, Record<string, string>> = {
    unemployment: { up: "+-++0", down: "-+--0", gUp: "+++-0", gDown: "---+0" },
    full: { up: "0000+", down: "-+--0", gUp: "0+0-+", gDown: "---+0" },
  };
  const order = ["תוצר הלאומי", "שער הריבית", "צריכה הפרטית", "השקעה", "רמת המחירים"];
  let checked = 0;
  for (const [id, state] of [["l5-summary-unemployment", "unemployment"], ["l5-summary-full", "full"]]) {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const q = draw(id, seed, "combined-model");
      q.choices.forEach((choice, i) => {
        const m = choice.match(/^(.+), (לא )?תחול (עלייה|ירידה) ב(.+)\.$/);
        if (!m || choice.includes("מלווה")) return;
        const key = /יגדיל את כמות|חיצוני חיובי/.test(m[1]) ? "up" : /יקטין את כמות|חיצוני שלילי/.test(m[1]) ? "down" : /תגדיל/.test(m[1]) ? "gUp" : "gDown";
        const at = order.indexOf(m[4]);
        assert.ok(at >= 0, choice);
        const happens = table[state][key][at] === (m[3] === "עלייה" ? "+" : "-");
        checked += 1;
        assert.equal(happens !== !!m[2], i === q.answer, `${state}: ${choice}`);
      });
    }
  }
  assert.ok(checked > SEEDS * 4, String(checked));
});
