import assert from "node:assert/strict";
import test from "node:test";
import { generateForLesson, generateOne, liveQuestionIds, NONE_TEXTS, statementTruth, templateIds } from "../lib/quiz-generate.ts";
import { mulberry32 } from "../lib/rng.ts";
import type { SessionQuestion } from "../lib/quiz-session.ts";
import { sideTotal } from "../lib/reports.ts";
import { slipText } from "../lib/slips.ts";

const LESSONS = ["national-accounts", "consumption", "keynes", "open-banks", "combined-model", "balance-of-payments", "fx-and-review"];
const SEEDS = 300;

function draws(lessonId: string) {
  const all: SessionQuestion[] = [];
  for (let seed = 1; seed <= SEEDS; seed += 1) all.push(...generateForLesson(lessonId, mulberry32(seed)));
  return all;
}

function numbers(text: string) {
  return [...text.matchAll(/−?\d[\d,]*(?:\.\d+)?/g)].map((match) => match[0].replaceAll(",", "").replace("−", "-"));
}

test("ten templates per lesson, with unique ids", () => {
  const total = LESSONS.reduce((sum, lessonId) => sum + templateIds(lessonId).length, 0);
  for (const lessonId of LESSONS) assert.ok(templateIds(lessonId).length >= 10, lessonId);
  assert.equal(liveQuestionIds().size, total);
});

test("every draw has five distinct choices, one answer, and booklet order", () => {
  for (const lessonId of LESSONS) {
    for (const question of draws(lessonId)) {
      assert.equal(question.choices.length, 5, question.id);
      assert.equal(new Set(question.choices).size, 5, `${question.id}: ${question.choices.join(" | ")}`);
      assert.ok(question.answer >= 0 && question.answer < 5, question.id);
      assert.equal(question.fixedOrder, true);
      assert.ok(question.choices.filter((choice) => NONE_TEXTS.includes(choice)).length <= 1, question.id);
    }
  }
});

test("every figure in the right answer is backed by the worked solution", () => {
  for (const lessonId of LESSONS) {
    for (const question of draws(lessonId)) {
      const right = question.choices[question.answer];
      if (NONE_TEXTS.includes(right)) continue;
      const solved = new Set(numbers(`${question.explanation} ${question.prompt}`));
      for (const figure of numbers(right).filter((n) => n !== "0" && n !== "1")) {
        assert.ok(solved.has(figure) || solved.has(figure.replace("-", "")) || solved.has(`-${figure}`), `${question.id}: ${figure} in "${right}" is not in the solution`);
      }
    }
  }
});

test("the missing-data distractor names a quantity, not a claim", () => {
  for (const lessonId of LESSONS) {
    for (const question of draws(lessonId)) {
      for (const choice of question.choices.filter((c) => c.startsWith("לא ניתן לחשב"))) {
        assert.doesNotMatch(choice, /\d| (יגדל|יקטן|ישתנה|תגדל|תקטן|תשתנה|יגדלו|יקטנו|ישתנו|היא|הוא|הם|הן|עלתה|ירדה|ירד|שווה) /, `${question.id}: ${choice}`);
      }
    }
  }
});

test("every draw is a different question", () => {
  for (const lessonId of LESSONS) {
    for (const id of templateIds(lessonId)) {
      const draws = new Set<string>();
      for (let seed = 1; seed <= 30; seed += 1) {
        const question = generateOne(lessonId, id, mulberry32(seed))!;
        draws.add(`${question.prompt}|${question.choices.join("|")}`);
      }
      assert.ok(draws.size >= 10, `${id} drew only ${draws.size} different questions`);
    }
  }
});

test("the answer is spread over the five positions", () => {
  const counts = [0, 0, 0, 0, 0];
  for (const lessonId of LESSONS) for (const question of draws(lessonId)) counts[question.answer] += 1;
  for (const count of counts) assert.ok(count > 0, counts.join(","));
});

/* Independent checks: recompute from the prompt, not from the generator. */

function data(prompt: string) {
  const map = new Map<string, number>();
  for (const match of prompt.matchAll(/([א-ת"'() ]+?)\s*[:–]\s*(−?\d[\d,]*)/g)) {
    map.set(match[1].trim(), Number(match[2].replaceAll(",", "").replace("−", "-")));
  }
  return map;
}

function rightAnswer(question: SessionQuestion) {
  return question.choices[question.answer];
}

test("three reports from taxes: the true statement matches a fresh calculation", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const question = generateOne("national-accounts", "l1-reports-taxes", mulberry32(seed))!;
    const d = data(question.prompt);
    const surplus = d.has("עודף יבוא") ? d.get("עודף יבוא")! : -d.get("עודף יצוא")!;
    const tn = d.get("מסים ישירים (מס הכנסה ומס חברות)")! - d.get("תשלומי העברה (קצבאות וכו')")!;
    const sg = tn - d.get("צריכה ציבורית")!;
    const inv = d.get("חיסכון אישי")! + sg + surplus;
    const c = d.get("תוצר לאומי")! + surplus - d.get("צריכה ציבורית")! - inv;
    const right = rightAnswer(question);
    if (NONE_TEXTS.includes(right)) continue;
    const fmt = (value: number) => new Intl.NumberFormat("en-US").format(Math.abs(value));
    if (right.includes("המסים נטו ")) assert.match(right, new RegExp(`המסים נטו (הם |היא |הוא )?\\(?-?${fmt(tn)}`), right);
    if (right.includes("ההשקעה הנקייה במשק ")) assert.match(right, new RegExp(`ההשקעה הנקייה במשק (הם |היא |הוא )?\\(?-?${fmt(inv)}`), right);
    if (right.includes("הצריכה הפרטית ")) assert.match(right, new RegExp(`הצריכה הפרטית (הם |היא |הוא )?\\(?-?${fmt(c)}`), right);
  }
});

test("income transfers follow the order: identical, constant or decreasing, direction", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const question = generateOne("consumption", "l2-transfer", mulberry32(seed))!;
    const right = question.choices[question.answer];
    if (question.prompt.startsWith("להלן מספר טענות")) continue;
    if (question.prompt.includes("שונות")) assert.match(right, /אין מספיק נתונים/);
    else if (question.prompt.includes("קבועה")) assert.match(right, /לא ישפיע/);
    else if (question.prompt.includes("יתר שוויון")) assert.match(right, /תגדל כאשר תגדל מידת השוויון/);
    else assert.match(right, /תקטן כאשר יגדל אי השוויון/);
  }
});

test("'necessarily' and 'may' match every world where the two quantities sum to the given sign", () => {
  for (const s of [1, -1] as const) {
    const worlds = ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).filter(([x, y]) => (x + y) * s > 0 || x !== y);
    for (const a of [1, -1] as const) {
      for (const b of [1, -1] as const) {
        const fits = worlds.filter(([x]) => x === a).filter(([x, y]) => !(x === -s && y === -s));
        const must = fits.length > 0 && fits.every(([, y]) => y === b);
        const may = fits.some(([, y]) => y === b);
        assert.equal(statementTruth("must", a, b, s), must, `must a=${a} b=${b} s=${s}`);
        assert.equal(statementTruth("may", a, b, s), may, `may a=${a} b=${b} s=${s}`);
      }
    }
  }
});

test("no two choices make the same claim in a different order", () => {
  const claim = (text: string) => {
    const body = text.replace(/\.$/, "");
    const parts = body.split(", ");
    const last = parts.pop()!;
    const cut = last.lastIndexOf(" ו");
    if (cut >= 0) parts.push(last.slice(0, cut), last.slice(cut + 2));
    else parts.push(last);
    return parts.sort().join("|");
  };
  for (const lessonId of LESSONS) {
    for (const question of draws(lessonId)) {
      const claims = question.choices.map(claim);
      assert.equal(new Set(claims).size, claims.length, `${question.id}: ${question.choices.join(" | ")}`);
    }
  }
});

test("every wrong choice names its slip, and the answer has none", () => {
  for (const lessonId of LESSONS) {
    for (const question of draws(lessonId)) {
      assert.equal(question.slips?.length, 5, question.id);
      question.slips!.forEach((slip, index) => {
        if (index === question.answer) assert.equal(slip, null, question.id);
        else assert.ok(slip && slipText(slip), `${question.id}: choice ${index} has no known slip (${slip})`);
      });
    }
  }
});

test("the three reports balance, and every unknown has a step with an explanation", () => {
  let boards = 0;
  for (const lessonId of LESSONS) {
    for (const question of draws(lessonId)) {
      if (!question.reports) continue;
      boards += 1;
      for (const account of question.reports.accounts) {
        assert.equal(sideTotal(account.right), sideTotal(account.left), `${question.id}: ${account.title}`);
      }
      const used = new Set(
        question.reports.accounts.flatMap((account) => [...account.right, ...account.left]).flatMap((cell) => (cell.step ? [cell.step] : [])),
      );
      assert.deepEqual([...used].sort((a, b) => a - b), question.reports.steps.map((_, index) => index + 1), question.id);
    }
  }
  assert.ok(boards > SEEDS * 5, `only ${boards} boards`);
});

test("Keynes equilibrium: solving the prompt's own functions gives the true statement", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const question = generateOne("keynes", "l3-equilibrium", mulberry32(seed))!;
    const n = (re: RegExp) => {
      const m = question.prompt.match(re);
      return m ? Number(m[1].replaceAll(",", "")) : null;
    };
    const a = n(/C = ([\d,]+) \+/)!;
    const mpc = n(/C = [\d,]+ \+ ([\d.]+)Yd/)!;
    const i0 = n(/I = ([\d,]+)/)!;
    const mpi = n(/I = [\d,]+ \+ ([\d.]+)Y/) ?? 0;
    const g = n(/G = ([\d,]+)/)!;
    const t = question.prompt.includes("תקציב מאוזן") ? g : n(/T = ([\d,]+)/)!;
    const y = Math.round(((a - mpc * t + i0 + g) / (1 - mpc - mpi)) * 100) / 100;
    const right = question.choices[question.answer];
    if (NONE_TEXTS.includes(right)) continue;
    const fmt = new Intl.NumberFormat("en-US").format(y);
    if (right.includes("התוצר בשיווי משקל")) assert.ok(right.includes(`התוצר בשיווי משקל במשק הוא ${fmt}`), `${right} (Y=${y})`);
    const c = Math.round(a + mpc * (y - t));
    if (right.includes("הצריכה הפרטית")) assert.ok(right.includes(`הצריכה הפרטית היא ${new Intl.NumberFormat("en-US").format(c)}`), `${right} (C=${c})`);
  }
});
