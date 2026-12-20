import { threeReports, type ReportBoard } from "./reports.ts";
import { mulberry32, pick, shuffleWith, type Rng } from "./rng.ts";
import type { SlipId } from "./slips.ts";
import type { SessionQuestion } from "./quiz-session.ts";

/**
 * Every practice and exam question is drawn here, in the booklet's style:
 * a block of data, then five statements, exactly one of them true. A false
 * statement differs from a true one in exactly one figure or one word, and
 * each such slip is tagged (lib/slips.ts) so a wrong answer can say what went
 * wrong. Numbers are new on every draw.
 */

/* ---------- formatting ---------- */

export function money(value: number) {
  const formatted = new Intl.NumberFormat("en-US").format(Math.abs(value));
  return value < 0 ? `−${formatted}` : formatted;
}

/** A figure inside a sum: negative numbers in parentheses, as on the board. */
function par(value: number) {
  return value < 0 ? `(${money(value)})` : money(value);
}

export function dec(value: number) {
  const text = String(Number(Math.abs(value).toFixed(2)));
  return value < 0 ? `−${text}` : text;
}

function steps(from: number, to: number, step: number) {
  const list: number[] = [];
  for (let value = from; value <= to; value += step) list.push(value);
  return list;
}

function child(rng: Rng): Rng {
  return mulberry32(Math.floor(rng() * 0x7fffffff));
}

/** Draws until the numbers satisfy every constraint of the template. */
function attempt<T>(rng: Rng, make: (rng: Rng) => T | null): T {
  let cursor = rng;
  for (let index = 0; index < 400; index += 1) {
    let value: T | null = null;
    try {
      value = make(cursor);
    } catch {
      // Too few distinct wrong statements for these numbers: draw again.
    }
    if (value) return value;
    cursor = child(cursor);
  }
  throw new Error("could not draw a consistent question");
}

/* ---------- statements ---------- */

export const NONE = "כל התשובות האחרות שגויות";
export const NONE_ALT = "אף תשובה אינה נכונה.";
export const NONE_TEXTS = [NONE, NONE_ALT];

/** How a figure reads inside a booklet statement: negatives in parentheses, as "(-100)". */
export function stated(value: number) {
  return value < 0 ? `(-${money(-value)})` : money(value);
}

export function statedDec(value: number) {
  return value < 0 ? `(-${dec(-value)})` : dec(value);
}

/** The verb that joins a label to its figure, as in "ההשקעה הנקייה במשק היא 250". */
function verbFor(label: string) {
  if (/ב$|היא$|הוא$|תהיה$|של$|ל$/.test(label)) return "";
  const first = label.split(" ")[0];
  if (/^(המסים|תשלומי|פקדונות)/.test(first)) return "הם";
  if (/^(הכנסות|הרזרבות|ההלוואות)/.test(first)) return "הן";
  if (/^(עודף|ברמת)/.test(first)) return "";
  return first.endsWith("ה") || first.endsWith("ת") ? "היא" : "הוא";
}

type Wrong = { text: string; slip: SlipId };
/** `subject` names what the fact measures, for the "cannot be computed" distractor. */
type Fact = { right: string; wrong: Wrong[]; subject?: string };
/** A wrong figure, and the slip that produces it. */
type W = [number, SlipId];

function uniqueWrongs(right: string, items: Wrong[]) {
  const seen = new Set<string>([right]);
  return items.filter((item) => (seen.has(item.text) ? false : (seen.add(item.text), true)));
}

/** A labelled figure, with the wrong figures typical slips would give. */
function fact(label: string, value: number, wrongs: W[], format: (value: number) => string = stated, positive = false): Fact {
  const verb = verbFor(label);
  const say = (item: number) =>
    label.endsWith("ב") ? `${label}־${format(item)}` : `${label} ${verb ? `${verb} ` : ""}${format(item)}`;
  const right = say(value);
  return {
    right,
    subject: label,
    wrong: uniqueWrongs(
      right,
      wrongs
        .filter(([item]) => Number.isFinite(item) && item !== value && (!positive || item > 0))
        .map(([item, slip]) => ({ text: say(item), slip })),
    ),
  };
}

function words(right: string, wrong: [string, SlipId][]): Fact {
  return { right, wrong: uniqueWrongs(right, wrong.map(([text, slip]) => ({ text, slip }))) };
}

export function budgetText(sg: number) {
  if (sg < 0) return `תקציב הממשלה בגירעון של ${money(-sg)}`;
  if (sg > 0) return `תקציב הממשלה בעודף של ${money(sg)}`;
  return "תקציב הממשלה מאוזן";
}

function budget(sg: number, wrongs: W[]): Fact {
  return words(budgetText(sg), [
    [budgetText(-sg), "budget-sign"],
    ...wrongs.filter(([item]) => item !== sg).map(([item, slip]): [string, SlipId] => [budgetText(item), slip]),
  ]);
}

export function tradeText(surplus: number) {
  if (surplus > 0) return `עודף היבוא ${money(surplus)}`;
  if (surplus < 0) return `עודף היצוא ${money(-surplus)}`;
  return "היבוא שווה ליצוא";
}

function trade(surplus: number, wrongs: W[]): Fact {
  const flipped = surplus > 0 ? `עודף היצוא ${money(surplus)}` : `עודף היבוא ${money(-surplus)}`;
  return words(tradeText(surplus), [
    [flipped, "surplus-sign"],
    ...wrongs.filter(([item]) => item !== surplus && item !== 0).map(([item, slip]): [string, SlipId] => [tradeText(item), slip]),
  ]);
}

function joinParts(parts: string[]) {
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(", ")} ו${parts[parts.length - 1]}`;
}

type Option = { text: string; key: string; slip: SlipId | null };

function sentence(rng: Rng, facts: Fact[], per: number, bad?: Fact): Option {
  const others = shuffleWith(
    facts.filter((item) => item !== bad),
    rng,
  ).slice(0, bad ? per - 1 : per);
  const wrong = bad ? pick(bad.wrong, rng) : null;
  const parts = [...others.map((item) => item.right), ...(wrong ? [wrong.text] : [])];
  // Two choices with the same parts in another order are the same claim.
  return { text: `${joinParts(shuffleWith(parts, rng))}.`, key: [...parts].sort().join("|"), slip: wrong?.slip ?? null };
}

type Built = { choices: string[]; answer: number; slips: (SlipId | null)[] };

/**
 * Five booklet choices. Usually one true statement among five; sometimes the
 * last choice is "all the others are wrong", either as the answer (four false
 * statements) or as a fifth false choice. No two choices make the same claim.
 */
function bookletChoices(rng: Rng, facts: Fact[]): Built {
  const usable = facts.filter((item) => item.wrong.length > 0);
  if (usable.length === 0) throw new Error("no fact can be made false");
  const size = facts.length >= 3 && rng() < 0.3 ? 3 : Math.min(2, facts.length);
  const roll = rng();
  const mode = roll < 0.15 ? "none-correct" : roll < 0.35 ? "none-wrong" : "plain";
  const truth = sentence(rng, facts, size);
  const need = mode === "none-wrong" ? 3 : 4;
  const keys = new Set([truth.key]);
  const falses: Option[] = [];
  const named = facts.map((item) => item.subject).filter((subject): subject is string => !!subject && !/^ב|ב$|\d/.test(subject));
  if (mode !== "none-correct" && named.length > 0 && rng() < 0.3) {
    falses.push({ text: `לא ניתן לחשב את ${pick(named, rng)} משום שחסרים נתונים.`, key: "missing", slip: "enough-data" });
  }
  for (let index = 0; index < 600 && falses.length < need; index += 1) {
    const option = sentence(rng, facts, size, pick(usable, rng));
    if (keys.has(option.key)) continue;
    keys.add(option.key);
    falses.push(option);
  }
  if (falses.length < need) throw new Error("not enough distinct false statements");
  return placeNone(rng, mode, truth, falses);
}

/** Puts "all the others are wrong" (or "no answer is right") in any position, as the booklet does. */
function placeNone(rng: Rng, mode: string, truth: Option | null, falses: Option[]): Built {
  const none: Option = { text: pick(NONE_TEXTS, rng), key: "none", slip: "missed-true" };
  if (mode === "plain" && truth) {
    const options = shuffleWith([truth, ...falses.slice(0, 4)], rng);
    return { choices: options.map((o) => o.text), answer: options.indexOf(truth), slips: options.map((o) => (o === truth ? null : o.slip)) };
  }
  const body = shuffleWith(mode === "none-correct" || !truth ? falses.slice(0, 4) : [truth, ...falses.slice(0, 3)], rng);
  const options = [...body];
  options.splice(rng() < 0.6 ? 4 : Math.floor(rng() * 5), 0, { ...none, slip: mode === "none-correct" ? null : "missed-true" });
  const answerOption = mode === "none-correct" || !truth ? options.find((o) => o.key === "none")! : truth;
  return {
    choices: options.map((o) => o.text),
    answer: options.indexOf(answerOption),
    slips: options.map((o) => (o === answerOption ? null : o.key === "none" ? "missed-true" : o.slip)),
  };
}

/** Five choices built from statements with known truth: one true, or none true and "no answer is right". */
export function statementChoices(rng: Rng, trues: [string, SlipId][], falses: [string, SlipId][]): Built {
  const wrong = shuffleWith(uniqueWrongs("", falses.map(([text, slip]) => ({ text, slip }))), rng);
  const noneCorrect = trues.length === 0 || rng() < 0.15;
  if (!noneCorrect && wrong.length < 4) throw new Error("need four false statements");
  const truth = noneCorrect ? null : { text: pick(trues, rng)[0], key: "t", slip: null };
  const opts = wrong.map((w, i) => ({ text: w.text, key: `f${i}`, slip: w.slip }));
  if (truth && rng() >= 0.25) return placeNone(rng, "plain", truth, opts);
  return placeNone(rng, noneCorrect ? "none-correct" : "none-wrong", truth, opts);
}

/** Five single statements, one true. */
function singleChoices(rng: Rng, right: string, wrong: [string, SlipId][]): Built {
  const pool = uniqueWrongs(right, wrong.map(([text, slip]) => ({ text, slip })));
  if (pool.length < 4) throw new Error(`need four wrong statements for: ${right}`);
  const options = shuffleWith([{ text: right, slip: null as SlipId | null }, ...shuffleWith(pool, rng).slice(0, 4)], rng);
  return {
    choices: options.map((item) => item.text),
    answer: options.findIndex((item) => item.text === right),
    slips: options.map((item) => item.slip),
  };
}

function question(
  base: { id: string; lessonId: string; topic: string; prompt: string; explanation: string; reports?: ReportBoard },
  built: Built,
): SessionQuestion {
  return { ...base, ...built, calc: true, fixedOrder: true };
}

const ASKS = [
  "איזו מהטענות הבאות נכונה?",
  "מנתונים אלו ניתן לקבוע ש:",
  "מנתונים אלו ניתן להסיק כי –",
  "בנסיבות המתוארות, איזה מההיגדים הבאים הוא הנכון ביותר?",
  "על סמך נתונים אלה, איזה מההיגדים הבאים הוא הנכון ביותר?",
];
const ask = (rng: Rng) => pick(ASKS, rng);
const year = (rng: Rng) => 2005 + Math.floor(rng() * 20);
const FAMILIES = ["כהן", "לוי", "חסכני", "צרכני", "ישראלי", "כוכבי", "נחמני", "בזבזני", "יוחננוף", "כץ"];
const family = (rng: Rng) => pick(FAMILIES, rng);
const DEFAULTS = "במשק זה הפירמות מחלקות את כל רווחיהן ולא קיים פחת.";

function dataLine(items: [string, number][]) {
  return items.map(([label, value]) => `${label}: ${money(value)}`).join(", ");
}

function tradeData(surplus: number): [string, number] {
  return surplus >= 0 ? ["עודף יבוא", surplus] : ["עודף יצוא", -surplus];
}

/* ---------- lesson 1: national accounts ---------- */

const L1 = "national-accounts";

function vaClosed(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const salesA = pick([3000, 4000, 5000, 6000, 8000], r);
    const invA = pick([0, 0, 500, 1000], r);
    const purchasesB = pick(steps(500, 3000, 500), r);
    const salesB = pick(steps(2500, 9000, 500), r);
    const invB = pick([500, 1000, 1500, 2000], r);
    if (purchasesB >= salesA) return null;
    const vaA = salesA + invA;
    const vaB = salesB + invB - purchasesB;
    if (vaB <= 0) return null;
    const y = vaA + vaB;
    const inv = invA + invB;
    const c = salesA + salesB - purchasesB;
    const facts = [
      fact("ההשקעה הנקייה במשק", inv, [[purchasesB, "purchases-as-i"], [invB === inv ? inv + purchasesB : invB, invB === inv ? "purchases-as-i" : "inventory-all"], [inv + 500, "calc"]], money, true),
      fact("הצריכה הפרטית", c, [[salesA + salesB, "forgot-purchases"], [c - invB, "calc"], [c + purchasesB, "forgot-purchases"]], money, true),
      fact("התוצר הלאומי", y, [[salesA + salesB + inv, "forgot-purchases"], [y + purchasesB, "forgot-purchases"], [salesA + salesB, "forgot-inventory"]], money, true),
    ];
    return question(
      {
        id: "l1-va-closed",
        lessonId: L1,
        topic: "ערכים מוספים",
        prompt: `במשק קיימות שתי פירמות ואין במשק ממשלה. בשנה מסוימת הסתכמו מכירות פירמה א' ב־${money(salesA)} ש"ח, ${invA ? `מלאי הפירמה גדל ב־${money(invA)} ש"ח` : "בלי שינוי במלאי"}, והיא לא ביצעה רכישות. באותה שנה רכשה פירמה ב' מפירמה א' סחורה בשווי ${money(purchasesB)} ש"ח, ומכרה סחורה בשווי ${money(salesB)} ש"ח. מלאי פירמה ב' גדל ב־${money(invB)} ש"ח. ${ask(r)}`,
        explanation: `ערך מוסף = מכירות + גידול במלאי − רכישות. פירמה א': ${money(vaA)}. פירמה ב': ${money(salesB)} + ${par(invB)} − ${money(purchasesB)} = ${money(vaB)}. Y = ${money(y)}. I = סך הגידול במלאי = ${money(inv)}. C = סך המכירות פחות הרכישות = ${money(salesA + salesB)} − ${money(purchasesB)} = ${money(c)}. בדיקה: C + I = ${money(c + inv)} = Y.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function vaGovernment(id: string, lessonId: string, withFirmWages: boolean) {
  return (rng: Rng): SessionQuestion =>
    attempt(rng, (r) => {
      const salesA = pick(steps(5000, 15000, 500), r);
      const invA = pick([0, 500, 1000], r);
      const purchasesB = pick(steps(1000, 5000, 500), r);
      const salesB = pick(steps(3000, 15000, 500), r);
      const invB = pick(steps(500, 2500, 500), r);
      const wages = pick(steps(1000, 4000, 500), r);
      const govPurchases = pick(steps(500, 3000, 500), r);
      const firmWages = pick(steps(2000, 9000, 1000), r);
      if (purchasesB >= salesA) return null;
      const vaA = salesA + invA;
      const vaB = salesB + invB - purchasesB;
      const sales = salesA + salesB;
      const c = sales - purchasesB - govPurchases;
      if (vaB <= 0 || c <= 0) return null;
      const y = vaA + vaB + wages;
      const g = wages + govPurchases;
      const inv = invA + invB;
      const facts = [
        fact("התוצר הלאומי הנקי", y, [[y + govPurchases, "gov-purchases-in-y"], [y - wages, "forgot-gov-wages"], withFirmWages ? [y + firmWages, "firm-wages"] : [y - govPurchases, "calc"]], money, true),
        fact("הצריכה הציבורית", g, [[govPurchases, "g-parts"], [wages, "g-parts"], [g + purchasesB, "calc"]], money, true),
        fact("הצריכה הפרטית", c, [[c + govPurchases, "c-gov-purchases"], [sales, "forgot-purchases"], [c - invB, "calc"]], money, true),
        fact("ההשקעה הנקייה במשק", inv, [[invB === inv ? inv + 500 : invB, invB === inv ? "calc" : "inventory-all"], [inv + purchasesB, "purchases-as-i"]], money, true),
      ];
      return question(
        {
          id,
          lessonId,
          topic: "ערכים מוספים עם ממשלה",
          prompt: `במשק קיימות שתי פירמות וממשלה. בשנה מסוימת הסתכמו מכירות פירמה א' ב־${money(salesA)} ש"ח${invA ? ` ומלאי הפירמה גדל ב־${money(invA)} ש"ח` : ", בלי שינוי במלאי"}. לפירמה א' לא היו רכישות${withFirmWages ? `, והיא שילמה לעובדיה שכר של ${money(firmWages)} ש"ח` : ""}. פירמה ב' רכשה מפירמה א' סחורה בשווי ${money(purchasesB)} ש"ח, מכרה סחורה בשווי ${money(salesB)} ש"ח, ומלאי פירמה ב' גדל ב־${money(invB)} ש"ח. הממשלה שילמה לעובדיה משכורות בסך ${money(wages)} ש"ח ורכשה מהפירמות סחורות בשווי ${money(govPurchases)} ש"ח. ${ask(r)}`,
          explanation: `ערך מוסף א' = ${money(vaA)}. ערך מוסף ב' = ${money(salesB)} + ${par(invB)} − ${money(purchasesB)} = ${money(vaB)}. Y = סכום הערכים המוספים + שכר הממשלה = ${money(vaA)} + ${par(vaB)} + ${par(wages)} = ${money(y)}. רכישות הממשלה לא נכנסות ל-Y.${withFirmWages ? " שכר הפירמה כבר בתוך הערך המוסף, ולכן מתעלמים ממנו." : ""} G = ${money(wages)} + ${par(govPurchases)} = ${money(g)}. I = ${money(inv)}. C = ${money(sales)} − ${money(purchasesB)} − ${money(govPurchases)} = ${money(c)}. בדיקה: C + G + I = ${money(c + g + inv)} = Y.`,
        },
        bookletChoices(r, facts),
      );
    });
}

function reportsFromTaxes(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const y = pick(steps(2000, 8000, 500), r);
    const sp = pick(steps(200, 1200, 100), r);
    const g = pick(steps(300, 1500, 100), r);
    const surplus = pick(steps(-400, 600, 100).filter((value) => value !== 0), r);
    const td = pick(steps(300, 1600, 100), r);
    const tr = pick(steps(100, 600, 100), r);
    const tn = td - tr;
    if (tn <= 0) return null;
    const sg = tn - g;
    const inv = sp + sg + surplus;
    const c = y + surplus - g - inv;
    const yd = y - tn;
    const national = sp + sg;
    if (inv <= 0 || c <= 0 || sg === 0 || yd !== c + sp) return null;
    const facts = [
      fact("המסים נטו", tn, [[td, "tn-transfers"], [td + tr, "tn-transfers"]], money, true),
      budget(sg, [[g - td, "tn-transfers"], [tn, "budget-calc"]]),
      fact("ההשקעה הנקייה במשק", inv, [[national, "in-vs-of"], [sp + surplus, "calc"], [inv - surplus * 2, "surplus-in-i"]], money, true),
      fact("הצריכה הפרטית", c, [[y - g - inv, "y-from-uses"], [c + surplus, "c-from-uses"], [c + sp, "c-from-uses"]], money, true),
      fact("ההכנסה הפנויה", yd, [[y, "yd-formula"], [y - td, "tn-transfers"], [yd + tr, "tn-transfers"]], money, true),
      fact("ההשקעה הנקייה של המשק", national, [[inv, "in-vs-of"], [sp, "calc"], [national + surplus, "in-vs-of"]]),
    ];
    const [tradeLabel, tradeValue] = tradeData(surplus);
    return question(
      {
        id: "l1-reports-taxes",
        lessonId: L1,
        topic: "שלושת הדוחות",
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח בשנת ${year(r)}: תוצר לאומי – ${money(y)}, חיסכון אישי – ${money(sp)}, צריכה ציבורית – ${money(g)}, ${tradeLabel} – ${money(tradeValue)}, מסים ישירים (מס הכנסה ומס חברות) – ${money(td)}, תשלומי העברה (קצבאות וכו') – ${money(tr)}. ${DEFAULTS} ${ask(r)}`,
        explanation: `TN = ${money(td)} − ${money(tr)} = ${money(tn)}. מתחילים בתקציב, שבו נעלם אחד: G = TN + BD, ולכן BD = ${money(-sg)} ו-SG = ${money(sg)} (${budgetText(sg)}). יצירת הון: I = SP + SB + SG + (IM − EX) = ${money(sp)} + 0 + ${par(sg)} + ${par(surplus)} = ${money(inv)}. מקורות ושימושים: C = Y + (IM − EX) − G − I = ${money(c)}. YD = Y − TN = ${money(yd)}, וגם C + SP = ${money(c + sp)}. ההשקעה הנקייה של המשק = SP + SB + SG = ${money(national)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb: 0, sg, tn, surplus }, [
          ["TN", `מסים נטו = מסים ישירים − תשלומי העברה = ${money(td)} − ${money(tr)} = ${money(tn)}.`],
          ["BD", `בתקציב נשאר נעלם אחד: BD = G − TN = ${money(g)} − ${money(tn)} = ${money(-sg)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["I", `ביצירת הון: I = ${money(sp)} + 0 + ${par(sg)} + ${par(surplus)} = ${money(inv)}.`],
          ["C", `במקורות ושימושים: C = ${money(y)} + ${par(surplus)} − ${money(g)} − ${money(inv)} = ${money(c)}.`],
        ]),
      },
      bookletChoices(r, facts),
    );
  });
}

function reportsFromNationalSaving(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const c = pick(steps(300, 3000, 100), r);
    const sp = pick(steps(100, 800, 50), r);
    const national = pick(steps(50, 800, 50), r);
    const surplus = pick(steps(-300, 400, 50).filter((value) => value !== 0), r);
    const incomeTax = pick(steps(50, 600, 10), r);
    const corpTax = pick(steps(10, 200, 10), r);
    const tr = pick(steps(10, 300, 10), r);
    const tn = incomeTax + corpTax - tr;
    const sg = national - sp;
    const g = tn - sg;
    const inv = national + surplus;
    const y = c + g + inv - surplus;
    const yd = c + sp;
    if (tn <= 0 || g <= 0 || inv <= 0 || y - tn !== yd || sg === 0) return null;
    const facts = [
      fact("ההשקעה הנקייה במשק", inv, [[national, "in-vs-of"], [national - surplus, "surplus-in-i"]], money, true),
      fact("התוצר הלאומי", y, [[c + g + inv, "y-from-uses"], [y + surplus * 2, "y-from-uses"], [y - tn, "yd-formula"]], money, true),
      fact("המסים נטו", tn, [[incomeTax + corpTax, "tn-transfers"], [incomeTax - tr, "tn-corp"]], money, true),
      fact("הצריכה הציבורית", g, [[tn, "budget-calc"], [tn + sg * 2, "budget-sign"]], money, true),
      fact("ההכנסה הפנויה", yd, [[y, "yd-formula"], [c, "yd-formula"], [yd - sp + national, "in-vs-of"]], money, true),
      budget(sg, [[sp, "in-vs-of"], [national, "in-vs-of"]]),
    ];
    return question(
      {
        id: "l1-reports-saving",
        lessonId: L1,
        topic: "שלושת הדוחות",
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח בשנת ${year(r)}: ${dataLine([
          ["צריכה פרטית", c],
          ["חיסכון אישי", sp],
          ["השקעה נקייה של המשק", national],
          tradeData(surplus),
          ["מס הכנסה", incomeTax],
          ["מס חברות", corpTax],
          ["דמי אבטלה וקצבאות", tr],
        ])}. ${DEFAULTS} ${ask(r)}`,
        explanation: `TN = ${money(incomeTax)} + ${par(corpTax)} − ${money(tr)} = ${money(tn)}. ההשקעה הנקייה של המשק היא SP + SB + SG, ולכן SG = ${money(national)} − ${money(sp)} = ${money(sg)} (${budgetText(sg)}). G = TN + BD = ${money(g)}. I = ${money(national)} + ${par(surplus)} = ${money(inv)}. Y = C + G + I − (IM − EX) = ${money(y)}. YD = C + SP = ${money(yd)}, וגם Y − TN = ${money(y - tn)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb: 0, sg, tn, surplus }, [
          ["TN", `מסים נטו = ${money(incomeTax)} + ${par(corpTax)} − ${money(tr)} = ${money(tn)}.`],
          ["SG", `ההשקעה של המשק = SP + SB + SG, ולכן SG = ${money(national)} − ${money(sp)} = ${money(sg)}.`],
          ["BD", `BD = −SG = ${money(-sg)}.`],
          ["G", `בתקציב: G = TN + BD = ${money(g)}.`],
          ["I", `ביצירת הון: I = ${money(national)} + ${par(surplus)} = ${money(inv)}.`],
          ["Y", `במקורות ושימושים: Y = C + G + I − (IM − EX) = ${money(y)}.`],
        ]),
      },
      bookletChoices(r, facts),
    );
  });
}

function reportsFromDisposable(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const g = pick(steps(300, 2000, 50), r);
    const sp = pick(steps(100, 1000, 50), r);
    const national = pick(steps(50, 1200, 50), r);
    const surplus = pick(steps(-300, 400, 50).filter((value) => value !== 0), r);
    const yd = pick(steps(800, 5000, 100), r);
    const c = yd - sp;
    const sg = national - sp;
    const tn = g + sg;
    const inv = national + surplus;
    const y = yd + tn;
    if (c <= 0 || tn <= 0 || inv <= 0 || sg === 0 || c + g + inv - surplus !== y) return null;
    const facts = [
      fact("המסים נטו", tn, [[g - sg, "budget-sign"], [g, "budget-calc"]], money, true),
      fact("הצריכה הפרטית", c, [[yd, "yd-formula"], [yd + sp, "yd-formula"]], money, true),
      fact("ההשקעה הנקייה במשק", inv, [[national, "in-vs-of"], [national - surplus, "surplus-in-i"]], money, true),
      fact("התוצר הלאומי", y, [[c + g + inv, "y-from-uses"], [yd, "yd-formula"], [y + surplus, "y-from-uses"]], money, true),
      budget(sg, [[sp, "in-vs-of"], [national, "in-vs-of"]]),
    ];
    return question(
      {
        id: "l1-reports-disposable",
        lessonId: L1,
        topic: "שלושת הדוחות",
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח בשנת ${year(r)}: ${dataLine([
          ["צריכה ציבורית", g],
          ["חיסכון אישי", sp],
          ["השקעה נקייה של המשק", national],
          tradeData(surplus),
          ["הכנסה פנויה", yd],
        ])}. ${DEFAULTS} ${ask(r)}`,
        explanation: `C = YD − SP = ${money(yd)} − ${money(sp)} = ${money(c)}. SG = ${money(national)} − ${money(sp)} = ${money(sg)} (${budgetText(sg)}). TN = G + SG = ${money(tn)}. I = ${money(national)} + ${par(surplus)} = ${money(inv)}. Y = YD + TN = ${money(y)}, וגם C + G + I − (IM − EX) = ${money(c + g + inv - surplus)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb: 0, sg, tn, surplus }, [
          ["C", `C = YD − SP = ${money(yd)} − ${money(sp)} = ${money(c)}.`],
          ["SG", `ההשקעה של המשק = SP + SB + SG, ולכן SG = ${money(national)} − ${money(sp)} = ${money(sg)}.`],
          ["BD", `BD = −SG = ${money(-sg)}.`],
          ["TN", `בתקציב: TN = G − BD = ${money(tn)}.`],
          ["I", `ביצירת הון: I = ${money(national)} + ${par(surplus)} = ${money(inv)}.`],
          ["Y", `במקורות ושימושים: Y = C + G + I − (IM − EX) = ${money(y)}. בדיקה: YD + TN = ${money(yd + tn)}.`],
        ]),
      },
      bookletChoices(r, facts),
    );
  });
}

function nationalIncome(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const wages = pick(steps(300, 900, 50), r);
    const rents = pick(steps(50, 250, 10), r);
    const interest = pick(steps(20, 150, 10), r);
    const sb = pick(steps(40, 200, 10), r);
    const dividends = pick(steps(30, 150, 10), r);
    const corpTax = pick(steps(20, 120, 10), r);
    const g = pick(steps(100, 400, 10), r);
    const incomeTax = pick(steps(60, 250, 10), r);
    const tr = pick(steps(10, 100, 10), r);
    const c = pick(steps(300, 900, 10), r);
    const surplus = pick(steps(-100, 200, 10).filter((value) => value !== 0), r);
    const y = wages + rents + interest + sb + dividends + corpTax;
    const tn = incomeTax + corpTax - tr;
    const yd = y - tn - sb;
    const sp = yd - c;
    const sg = tn - g;
    const national = sp + sb + sg;
    const inv = national + surplus;
    if (tn <= 0 || sp <= 0 || inv <= 0 || sg === 0 || c + g + inv - surplus !== y) return null;
    const label = pick(["התוצר הלאומי", "ההכנסה הלאומית"], r);
    const facts = [
      fact(label, y, [[y - corpTax, "income-items"], [y - sb, "income-items"], [y + tr, "income-items"]], money, true),
      fact("המסים נטו", tn, [[incomeTax - tr, "tn-corp"], [incomeTax + corpTax, "tn-transfers"]], money, true),
      fact("ההכנסה הפנויה", yd, [[y - tn, "sb-in-yd"], [y - sb, "yd-formula"], [yd + corpTax, "tn-corp"]], money, true),
      fact("החיסכון האישי", sp, [[sp + sb, "sb-in-yd"], [yd - c - sb, "sb-in-yd"]], money, true),
      fact("ההשקעה הנקייה במשק", inv, [[national, "in-vs-of"], [inv + sb, "calc"]], money, true),
      fact("ההשקעה הנקייה של המשק", national, [[inv, "in-vs-of"], [national - sb, "in-vs-of"]]),
      budget(sg, [[tn, "budget-calc"], [-g, "budget-calc"]]),
    ];
    const [tradeLabel, tradeValue] = tradeData(surplus);
    return question(
      {
        id: "l1-national-income",
        lessonId: L1,
        topic: "הכנסה לאומית",
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח בשנת ${year(r)}: ${dataLine([
          ["תשלומי שכר", wages],
          ["רנטות", rents],
          ["תשלומי ריבית", interest],
          ["רווחי הפירמות שלא חולקו", sb],
          ["תשלומי דיבידנד", dividends],
          ["צריכה ציבורית", g],
          ["מס הכנסה", incomeTax],
          ["מס חברות", corpTax],
          ["תשלומי העברה", tr],
          ["צריכה פרטית", c],
          [tradeLabel, tradeValue],
        ])}. במשק זה אין פחת ולא קיימים מסים עקיפים וסובסידיות. ${ask(r)}`,
        explanation: `הכנסה לאומית = שכר + רנטות + ריבית + רווחים שלא חולקו + דיבידנד + מס חברות = ${money(y)} = Y. TN = ${money(incomeTax)} + ${par(corpTax)} − ${money(tr)} = ${money(tn)}. SB = ${money(sb)}. YD = Y − TN − SB = ${money(yd)}. SP = YD − C = ${money(sp)}. SG = TN − G = ${money(sg)} (${budgetText(sg)}). ההשקעה הנקייה של המשק = ${money(sp)} + ${par(sb)} + ${par(sg)} = ${money(national)}. I = ${money(national)} + ${par(surplus)} = ${money(inv)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb, sg, tn, surplus }, [
          ["Y", `הכנסה לאומית = ${money(wages)} + ${par(rents)} + ${par(interest)} + ${par(sb)} + ${par(dividends)} + ${par(corpTax)} = ${money(y)} = Y.`],
          ["SB", `רווחים שלא חולקו הם SB = ${money(sb)}.`],
          ["TN", `מסים נטו = ${money(incomeTax)} + ${par(corpTax)} − ${money(tr)} = ${money(tn)}.`],
          ["BD", `בתקציב: BD = G − TN = ${money(-sg)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["SP", `YD = Y − TN − SB = ${money(yd)}, ולכן SP = YD − C = ${money(sp)}.`],
          ["I", `ביצירת הון: I = ${money(sp)} + ${par(sb)} + ${par(sg)} + ${par(surplus)} = ${money(inv)}.`],
        ]),
      },
      bookletChoices(r, facts),
    );
  });
}

function grossNet(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const yGross = pick(steps(3000, 12000, 500), r);
    const iGross = pick(steps(400, 2500, 100), r);
    const depreciation = pick(steps(50, 350, 50), r);
    const g = pick(steps(500, 3000, 100), r);
    const c = yGross - g - iGross;
    if (c <= 0 || depreciation >= iGross) return null;
    const yNet = yGross - depreciation;
    const iNet = iGross - depreciation;
    const facts = [
      fact("התוצר הלאומי הנקי", yNet, [[yGross, "gross-net"], [yGross + depreciation, "gross-net"], [yNet - depreciation, "gross-net"]], money, true),
      fact("ההשקעה הנקייה במשק", iNet, [[iGross, "gross-net"], [iGross + depreciation, "gross-net"], [iNet - depreciation, "gross-net"]], money, true),
      fact("הצריכה הפרטית", c, [[c - depreciation, "depreciation"], [c + depreciation, "depreciation"]], money, true),
      fact("הצריכה הציבורית", g, [[g - depreciation, "depreciation"], [g + depreciation, "depreciation"]], money, true),
    ];
    return question(
      {
        id: "l1-gross-net",
        lessonId: L1,
        topic: "גולמי ונקי",
        prompt: `במשק סגור התוצר הלאומי הגולמי הוא ${money(yGross)}, ההשקעה הגולמית במשק ${money(iGross)}, והצריכה הציבורית ${money(g)}. הפחת במשק הוא ${money(depreciation)}. ${ask(r)}`,
        explanation: `ההבדל בין גולמי לנקי הוא הפחת, והוא חל רק על Y ועל I, אותו פחת. Y נקי = ${money(yGross)} − ${money(depreciation)} = ${money(yNet)}. I נקי = ${money(iGross)} − ${money(depreciation)} = ${money(iNet)}. C = Y − G − I = ${money(c)} בשתי השפות, ו-G לא משתנה. בדיקה בנקי: C + G + I = ${money(c + g + iNet)}.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function netTaxes(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const td = pick(steps(400, 2000, 50), r);
    const tr = pick(steps(100, 800, 50), r);
    const ti = pick(steps(200, 1200, 50), r);
    const subsidies = pick(steps(50, 400, 50), r);
    const g = pick(steps(800, 3000, 100), r);
    const y = pick(steps(4000, 12000, 500), r);
    const tdn = td - tr;
    const tin = ti - subsidies;
    const tn = tdn + tin;
    const sg = tn - g;
    const yd = y - tn;
    if (tdn <= 0 || tin <= 0 || sg === 0) return null;
    const facts = [
      fact("המסים נטו", tn, [[td + ti - tr, "tn-subsidies"], [td + ti, "tn-transfers"], [tdn, "calc"]], money, true),
      fact("המסים הישירים נטו", tdn, [[td, "tn-transfers"], [td + tr, "tn-transfers"]], money, true),
      fact("המסים העקיפים נטו", tin, [[ti, "tn-subsidies"], [ti + subsidies, "tn-subsidies"]], money, true),
      fact("ההכנסה הפנויה", yd, [[y - td - ti, "tn-transfers"], [y - tdn, "yd-formula"], [y, "yd-formula"]], money, true),
      budget(sg, [[g - td, "budget-calc"], [td + ti - g, "tn-transfers"]]),
    ];
    return question(
      {
        id: "l1-net-taxes",
        lessonId: L1,
        topic: "מסים נטו ותקציב",
        prompt: `להלן נתונים שנמדדו במשק בשנה מסוימת: ${dataLine([
          ["תוצר לאומי", y],
          ["מסים ישירים", td],
          ["תשלומי העברה", tr],
          ["מסים עקיפים", ti],
          ["סובסידיות", subsidies],
          ["צריכה ציבורית", g],
        ])}. ${DEFAULTS} ${ask(r)}`,
        explanation: `TDn = ${money(td)} − ${money(tr)} = ${money(tdn)}. TIn = ${money(ti)} − ${money(subsidies)} = ${money(tin)}. TN = ${money(tn)}. G = TN + BD, ולכן SG = ${money(sg)} (${budgetText(sg)}). YD = Y − TN − SB = ${money(yd)}.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function sourcesAndUses(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const y = pick(steps(2000, 9000, 100), r);
    const c = pick(steps(800, 6000, 100), r);
    const g = pick(steps(200, 2000, 100), r);
    const im = pick(steps(100, 1500, 50), r);
    const ex = pick(steps(100, 1500, 50), r);
    const tn = pick(steps(100, 2000, 50), r);
    const inv = y + im - c - g - ex;
    const surplus = im - ex;
    const sg = tn - g;
    const sp = inv - sg - surplus;
    const yd = y - tn;
    if (inv <= 0 || sp <= 0 || surplus === 0 || sg === 0 || yd !== c + sp) return null;
    const facts = [
      fact("ההשקעה הנקייה במשק", inv, [[y - c - g, "y-from-uses"], [inv + 2 * ex, "surplus-sign"], [inv - surplus, "surplus-in-i"]], money, true),
      trade(surplus, []),
      fact("החיסכון האישי", sp, [[sp + surplus * 2, "surplus-sign"], [inv - sg, "surplus-in-i"], [sp - sg * 2, "budget-sign"]], money, true),
      budget(sg, [[g, "budget-calc"], [tn, "budget-calc"]]),
      fact("ההכנסה הפנויה", yd, [[y, "yd-formula"], [c, "yd-formula"], [yd + sp, "yd-formula"]], money, true),
    ];
    return question(
      {
        id: "l1-sources-uses",
        lessonId: L1,
        topic: "מקורות ושימושים",
        prompt: `להלן נתונים שנמדדו במשק פתוח בשנת ${year(r)}: ${dataLine([
          ["תוצר לאומי נקי", y],
          ["צריכה פרטית", c],
          ["צריכה ציבורית", g],
          ["יבוא", im],
          ["יצוא", ex],
          ["מסים נטו", tn],
        ])}. ${DEFAULTS} ${ask(r)}`,
        explanation: `Y + IM = C + G + I + EX, ולכן I = ${money(y)} + ${par(im)} − ${money(c)} − ${money(g)} − ${money(ex)} = ${money(inv)}. IM − EX = ${money(surplus)}: ${tradeText(surplus)}. SG = TN − G = ${money(sg)} (${budgetText(sg)}). יצירת הון: SP + SB + SG + IM = I + EX, ולכן SP = ${money(sp)}. YD = Y − TN = ${money(yd)}, וגם C + SP = ${money(c + sp)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb: 0, sg, tn, surplus, im, ex }, [
          ["I", `במקורות ושימושים: I = Y + IM − C − G − EX = ${money(inv)}.`],
          ["BD", `בתקציב: BD = G − TN = ${money(-sg)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["SP", `ביצירת הון: SP = I + EX − SG − IM = ${money(sp)}.`],
        ]),
      },
      bookletChoices(r, facts),
    );
  });
}

/* ---------- lesson 2: consumption and saving ---------- */

const L2 = "consumption";

function household(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const wages = pick(steps(60000, 140000, 2000), r);
    const capital = pick([-6000, -4000, -2000, 4000, 6000, 10000, 12000], r);
    const allowances = pick(steps(2000, 8000, 1000), r);
    const rentIn = pick([0, 0, 12000, 24000], r);
    const food = pick(steps(30000, 80000, 2000), r);
    const interest = pick(steps(1000, 6000, 500), r);
    const rentOut = pick([0, 0, 24000, 36000], r);
    const principal = pick(steps(10000, 40000, 2000), r);
    const stocks = pick(steps(5000, 30000, 5000), r);
    const used = pick([0, 0, 20000, 35000], r);
    const yd = wages + capital + allowances + rentIn;
    const c = food + interest + rentOut;
    const sp = yd - c;
    if (sp === 0) return null;
    const income = [
      `הכנסות נטו משכר ${money(wages)} ש"ח`,
      capital > 0 ? `רווחי הון שמומשו ${money(capital)} ש"ח` : `הפסד הון שמומש ${money(-capital)} ש"ח`,
      `קצבאות ${money(allowances)} ש"ח`,
      rentIn ? `דמי שכירות שהתקבלו ${money(rentIn)} ש"ח` : "",
    ].filter(Boolean);
    const spending = [
      `מזון וביגוד ${money(food)} ש"ח`,
      `ריבית על הלוואות ${money(interest)} ש"ח`,
      rentOut ? `שכר דירה ששולם ${money(rentOut)} ש"ח` : "",
      `החזר קרן המשכנתה ${money(principal)} ש"ח`,
      `רכישת מניות ${money(stocks)} ש"ח`,
      used ? `רכישת רכב משומש ${money(used)} ש"ח` : "",
    ].filter(Boolean);
    const facts = [
      fact("ההכנסה הפנויה", yd, [[yd - 2 * capital, capital < 0 ? "capital-loss" : "income-missing"], [yd - interest, "interest-c"], [yd - allowances, "income-missing"]], money, true),
      fact("הצריכה הפרטית", c, [[c + principal, "c-not-final"], [c + stocks, "c-not-final"], [c - interest, "interest-c"], [used ? c + used : c + principal + stocks, "c-not-final"]], money, true),
      fact("החיסכון האישי", sp, [[sp - principal, "c-not-final"], [sp + interest, "interest-c"], [sp - 2 * capital, capital < 0 ? "capital-loss" : "income-missing"]]),
    ];
    return question(
      {
        id: "l2-household",
        lessonId: L2,
        topic: "הכנסה פנויה וצריכה",
        prompt: `להלן מספר נתונים כפי שנמסרו על ידי משפחת ${family(r)} עבור שנת ${year(r)}: ${[...income, ...spending].join(", ")}. על פי נתונים אלו בלבד, ${pick(["איזו מהטענות הבאות נכונה?", "איזה מההיגדים הבאים הוא הנכון ביותר?"], r)}`,
        explanation: `YD = ${rentIn ? "שכר + הון + קצבאות + שכירות שהתקבלה" : "שכר + הון + קצבאות"} = ${money(yd)}${capital < 0 ? " (הפסד הון מורידים)" : ""}. C כולל רק שימוש סופי: מזון וביגוד, ריבית ששולמה${rentOut ? " ושכר דירה ששולם" : ""} = ${money(c)}. קרן המשכנתה, מניות${used ? " ומוצר משומש" : ""} לא נכנסים ל-C. SP = YD − C = ${money(sp)}.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function twoLevels(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const yd1 = pick([4000, 5000, 8000, 10000, 20000], r);
    const apc1 = pick([85, 90, 95, 110, 120, 125, 140, 150], r);
    const c1 = (yd1 * apc1) / 100;
    const delta = pick([1000, 2000, 2500, 4000, 5000], r);
    const mpc = pick([5, 6, 7, 8, 9], r) / 10;
    const dc = delta * mpc;
    if (!Number.isInteger(c1) || !Number.isInteger(dc) || mpc >= apc1 / 100) return null;
    const ds = delta - dc;
    const sp1 = yd1 - c1;
    const aps1 = Number((1 - apc1 / 100).toFixed(2));
    const mps = Number((1 - mpc).toFixed(2));
    const facts = [
      fact("הנטייה השולית לצרוך", mpc, [[apc1 / 100, "avg-vs-marginal"], [mps, "consume-vs-save"], [Number((dc / (yd1 + delta)).toFixed(2)), "avg-vs-marginal"]], statedDec),
      fact("הנטייה השולית לחסוך", mps, [[mpc, "consume-vs-save"], [aps1, "avg-vs-marginal"]], statedDec),
      fact("ברמת ההכנסה הראשונה הנטייה הממוצעת לצרוך", apc1 / 100, [[mpc, "avg-vs-marginal"], [Number((apc1 / 100 + 0.1).toFixed(2)), "calc"], [aps1, "consume-vs-save"]], statedDec),
      fact("ברמת ההכנסה הראשונה הנטייה הממוצעת לחסוך", aps1, [[-aps1, "sign"], [mps, "avg-vs-marginal"], [Number((aps1 + 0.1).toFixed(2)), "calc"]], statedDec),
      fact("החיסכון גדל ב", ds, [[dc, "consume-vs-save"], [-ds, "sign"], [delta, "calc"]]),
      words("הנטייה הממוצעת לצרוך ירדה", [["הנטייה הממוצעת לצרוך עלתה", "arrows"], ["הנטייה הממוצעת לחסוך ירדה", "arrows"]]),
    ];
    return question(
      {
        id: "l2-two-levels",
        lessonId: L2,
        topic: "נטיות ממוצעות ושוליות",
        prompt: `כאשר ההכנסה הפנויה של משפחה הייתה ${money(yd1)} ש"ח, הצריכה הפרטית שלה עמדה על ${money(c1)} ש"ח. כאשר ההכנסה הפנויה עלתה ל־${money(yd1 + delta)} ש"ח, הצריכה עלתה ל־${money(c1 + dc)} ש"ח. ${ask(r)}`,
        explanation: `APC = C / Yd = ${money(c1)} / ${money(yd1)} = ${dec(apc1 / 100)}, ו-APS = ${dec(aps1)} (החיסכון ${money(sp1)}). ΔYd = ${money(delta)}, ΔC = ${money(dc)}, ΔSp = ${money(ds)}. MPC = ${dec(mpc)} ו-MPS = ${dec(mps)}. כשההכנסה הפנויה עולה, C, Sp ו-APS עולים, ורק APC יורד.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function mpcAtLevel(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const mpc = pick([4, 5, 6, 7, 8, 9], r) / 10;
    const yd = pick([4000, 5000, 8000, 10000, 12000, 20000], r);
    const apc = pick([80, 90, 110, 120, 125, 130, 150], r);
    const c = (yd * apc) / 100;
    const step = pick([1000, 2000, 500], r);
    const dc = Math.round(step * mpc);
    if (!Number.isInteger(c)) return null;
    const sp = yd - c;
    const aps = Number((1 - apc / 100).toFixed(2));
    const mps = Number((1 - mpc).toFixed(2));
    const facts = [
      fact("החיסכון האישי", sp, [[-sp, "sign"], [Math.round(sp * mpc), "avg-vs-marginal"]]),
      fact("הנטייה הממוצעת לצרוך", apc / 100, [[mpc, "avg-vs-marginal"], [aps, "consume-vs-save"], [Number((apc / 100 + 0.1).toFixed(2)), "calc"]], statedDec),
      fact("הנטייה הממוצעת לחסוך", aps, [[-aps, "sign"], [mps, "avg-vs-marginal"]], statedDec),
      fact(`עלייה של ${money(step)} בהכנסה תגדיל את הצריכה ב`, dc, [[step - dc, "consume-vs-save"], [Math.round((step * apc) / 100), "avg-vs-marginal"], [step, "calc"]]),
      fact("הנטייה השולית לחסוך", mps, [[mpc, "consume-vs-save"], [aps, "avg-vs-marginal"]], statedDec),
    ];
    return question(
      {
        id: "l2-mpc-level",
        lessonId: L2,
        topic: "נטייה שולית ברמת הכנסה",
        prompt: `לגבי משפחה ידוע כי הנטייה השולית שלה לצרוך היא ${dec(mpc)}. ברמת הכנסה פנויה של ${money(yd)} ש"ח הצריכה הפרטית שלה היא ${money(c)} ש"ח. ${ask(r)}`,
        explanation: `Sp = ${money(yd)} − ${money(c)} = ${money(sp)}. APC = ${money(c)} / ${money(yd)} = ${dec(apc / 100)}, APS = ${dec(aps)}. MPS = 1 − ${dec(mpc)} = ${dec(mps)}. תוספת של ${money(step)}: ΔC = ${dec(mpc)} × ${money(step)} = ${money(dc)}, ו-ΔSp = ${money(step - dc)}. הנטייה הממוצעת נוגעת לרמת ההכנסה, השולית לתוספת.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function linearAt(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const a = pick(steps(100, 3000, 100), r);
    const b = pick([5, 6, 7, 8, 9], r) / 10;
    const yd = pick([1000, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000], r);
    const c = Math.round(a + b * yd);
    const apc = Number((c / yd).toFixed(4));
    if (Math.abs(apc * 100 - Math.round(apc * 100)) > 1e-9) return null;
    const sp = yd - c;
    const aps = Number((1 - apc).toFixed(2));
    const mps = Number((1 - b).toFixed(2));
    const facts = [
      fact("הצריכה הפרטית", c, [[Math.round(b * yd), "intercept"], [a + yd, "calc"], [c - a, "intercept"]], money, true),
      fact("החיסכון האישי", sp, [[-sp, "sign"], [Math.round(yd - b * yd), "intercept"], [sp + a, "intercept"]]),
      fact("הנטייה הממוצעת לצרוך", apc, [[b, "avg-vs-marginal"], [aps, "consume-vs-save"], [Number((apc + 0.1).toFixed(2)), "calc"]], statedDec),
      fact("הנטייה הממוצעת לחסוך", aps, [[mps, "avg-vs-marginal"], [-aps, "sign"]], statedDec),
      fact("הנטייה השולית לחסוך", mps, [[b, "consume-vs-save"], [aps, "avg-vs-marginal"]], statedDec),
    ];
    return question(
      {
        id: "l2-linear",
        lessonId: L2,
        topic: "פונקציה ליניארית",
        prompt: `פונקציית הצריכה של משפחה היא C = ${money(a)} + ${dec(b)}Yd. ההכנסה הפנויה של המשפחה היא ${money(yd)} ש"ח. ${ask(r)}`,
        explanation: `${money(a)} הוא הצריכה בהכנסה 0, ו-${dec(b)} הוא השיפוע, כלומר MPC, ולכן MPS = ${dec(mps)}. C = ${money(a)} + ${dec(b)} × ${money(yd)} = ${money(c)}. Sp = ${money(sp)}. APC = ${dec(apc)}, APS = ${dec(aps)}.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function linearTable(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const a = pick(steps(100, 2000, 100), r);
    const b10 = pick([5, 6, 7, 8, 9], r);
    const b = b10 / 10;
    const yd1 = pick(steps(1000, 5000, 1000), r);
    const yd2 = yd1 + pick([1000, 2000, 3000], r);
    const yd3 = yd2 + pick([1000, 2000], r);
    const breakEven = (a * 10) / (10 - b10);
    const at = (yd: number) => a + (b10 * yd) / 10;
    if (!Number.isInteger(breakEven) || ![yd1, yd2, yd3].every((yd) => Number.isInteger(at(yd)))) return null;
    const facts = [
      fact("הנטייה השולית לצרוך", b, [[Number((at(yd1) / yd1).toFixed(2)), "avg-vs-marginal"], [Number((1 - b).toFixed(2)), "consume-vs-save"]], statedDec),
      fact("הצריכה בהכנסה פנויה 0 היא", a, [[at(yd1) - yd1, "intercept"], [a * 2, "intercept"], [Math.round(at(yd1) - yd1 * (1 - b)), "intercept"]], money, true),
      fact(`בהכנסה פנויה של ${money(yd3)} הצריכה תהיה`, at(yd3), [[at(yd2) + (yd3 - yd2), "avg-vs-marginal"], [(b10 * yd3) / 10, "intercept"], [at(yd3) + a, "intercept"]], money, true),
      fact("החיסכון שווה 0 בהכנסה פנויה של", breakEven, [[a, "break-even"], [Math.round(a / b), "break-even"], [breakEven * 2, "break-even"]], money, true),
    ];
    return question(
      {
        id: "l2-linear-table",
        lessonId: L2,
        topic: "פונקציה ליניארית מטבלה",
        prompt: `פונקציית הצריכה של משפחה ליניארית. בהכנסה פנויה של ${money(yd1)} ש"ח הצריכה היא ${money(at(yd1))} ש"ח, ובהכנסה פנויה של ${money(yd2)} ש"ח הצריכה היא ${money(at(yd2))} ש"ח. ${ask(r)}`,
        explanation: `MPC = ΔC / ΔYd = ${money(at(yd2) - at(yd1))} / ${money(yd2 - yd1)} = ${dec(b)}. החיתוך: ${money(at(yd1))} − ${dec(b)} × ${money(yd1)} = ${money(a)}, כלומר C = ${money(a)} + ${dec(b)}Yd. ב-${money(yd3)}: C = ${money(at(yd3))}. החיסכון 0 כש-Yd = C: Yd = ${money(a)} / ${dec(1 - b)} = ${money(breakEven)}.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function reviewReports(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const g = pick(steps(1000, 5000, 100), r);
    const sp = pick(steps(500, 4000, 100), r);
    const sb = pick(steps(0, 2000, 100), r);
    const bd = pick(steps(-800, 2500, 100).filter((value) => value !== 0), r);
    const yd = pick(steps(5000, 20000, 100), r);
    const inv = pick(steps(1000, 8000, 100), r);
    const taxes = pick(steps(1000, 5000, 50), r);
    const c = yd - sp;
    const tn = g - bd;
    const tr = taxes - tn;
    const sg = -bd;
    const national = sp + sb + sg;
    const surplus = inv - national;
    const y = yd + tn + sb;
    if (c <= 0 || tn <= 0 || tr <= 0 || surplus === 0 || c + g + inv - surplus !== y) return null;
    const facts = [
      fact("הצריכה הפרטית", c, [[yd, "yd-formula"], [yd + sp, "yd-formula"], [c + 100, "calc"]], money, true),
      fact("המסים נטו", tn, [[g + bd, "budget-sign"], [taxes, "tn-transfers"], [g, "budget-calc"]], money, true),
      fact("תשלומי ההעברה", tr, [[taxes - g, "budget-calc"], [tr + 300, "calc"], [bd, "budget-calc"]], money, true),
      trade(surplus, [[surplus + sb, "in-vs-of"]]),
      fact("התוצר הלאומי", y, [[yd + tn, "sb-in-yd"], [c + g + inv, "y-from-uses"], [y + surplus, "y-from-uses"]], money, true),
      fact("ההשקעה הנקייה של המשק", national, [[inv, "in-vs-of"], [sp + sb, "in-vs-of"]]),
    ];
    return question(
      {
        id: "l2-review-reports",
        lessonId: L2,
        topic: "שלושת הדוחות, חזרה",
        prompt: `להלן נתונים שנמדדו במשק פתוח בשנת ${year(r)}: ${dataLine([
          ["צריכה ציבורית", g],
          ["חיסכון אישי", sp],
          ["חיסכון עסקי", sb],
        ])}, ${bd > 0 ? `גירעון בתקציב הממשלה: ${money(bd)}` : `עודף בתקציב הממשלה: ${money(-bd)}`}, ${dataLine([
          ["הכנסה פנויה", yd],
          ["השקעה נקייה במשק", inv],
        ])}. המסים הישירים (מס הכנסה ומס חברות) לפני תשלומי העברה הסתכמו ב־${money(taxes)}. במשק אין פחת. ${ask(r)}`,
        explanation: `C = YD − SP = ${money(c)}. TN = G − BD = ${money(tn)}. תשלומי ההעברה = ${money(taxes)} − ${money(tn)} = ${money(tr)}. SG = ${money(sg)}. ההשקעה הנקייה של המשק = ${money(sp)} + ${par(sb)} + ${par(sg)} = ${money(national)}. IM − EX = I − ${money(national)} = ${money(surplus)}: ${tradeText(surplus)}. Y = YD + TN + SB = ${money(y)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb, sg, tn, surplus }, [
          ["C", `C = YD − SP = ${money(yd)} − ${money(sp)} = ${money(c)}.`],
          ["TN", `בתקציב: TN = G − BD = ${money(tn)}. תשלומי ההעברה = ${money(taxes)} − ${money(tn)} = ${money(tr)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["TRADE", `ביצירת הון: IM − EX = I − (SP + SB + SG) = ${money(surplus)}: ${tradeText(surplus)}.`],
          ["Y", `Y = YD + TN + SB = ${money(y)}. בדיקה במקורות ושימושים: C + G + I − (IM − EX) = ${money(c + g + inv - surplus)}.`],
        ]),
      },
      bookletChoices(r, facts),
    );
  });
}

function incomeFall(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const yd2 = pick([4000, 5000, 8000, 10000], r);
    const apc2 = pick([90, 110, 120, 125, 140, 150], r);
    const c2 = (yd2 * apc2) / 100;
    const delta = pick([1000, 2000, 2500], r);
    const mpc = pick([5, 6, 7, 8], r) / 10;
    const dc = delta * mpc;
    if (!Number.isInteger(c2) || !Number.isInteger(dc) || mpc >= apc2 / 100) return null;
    const yd1 = yd2 + delta;
    const c1 = c2 + dc;
    const ds = delta - dc;
    const facts = [
      fact("הצריכה ירדה ב", dc, [[ds, "consume-vs-save"], [delta, "calc"], [c1 - yd2, "calc"]], money, true),
      fact("החיסכון ירד ב", ds, [[dc, "consume-vs-save"], [delta, "calc"]], money, true),
      fact("הנטייה השולית לצרוך", mpc, [[Number((c2 / yd2).toFixed(2)), "avg-vs-marginal"], [Number((1 - mpc).toFixed(2)), "consume-vs-save"]], statedDec),
      words("הנטייה הממוצעת לצרוך עלתה", [["הנטייה הממוצעת לצרוך ירדה", "arrows"], ["הנטייה הממוצעת לצרוך לא השתנתה", "arrows"]]),
      words("הנטייה הממוצעת לחסוך ירדה", [["הנטייה הממוצעת לחסוך עלתה", "arrows"], ["הנטייה הממוצעת לחסוך לא השתנתה", "arrows"]]),
    ];
    return question(
      {
        id: "l2-income-fall",
        lessonId: L2,
        topic: "ירידה בהכנסה",
        prompt: `ההכנסה הפנויה של משפחה ירדה מ־${money(yd1)} ש"ח ל־${money(yd2)} ש"ח, והצריכה הפרטית שלה ירדה מ־${money(c1)} ש"ח ל־${money(c2)} ש"ח. ${ask(r)}`,
        explanation: `ΔYd = −${money(delta)}, ΔC = −${money(dc)}, ΔSp = −${money(ds)}. MPC = ${dec(mpc)}, כי מינוס חלקי מינוס הוא פלוס. כשההכנסה הפנויה יורדת החצים מתהפכים: C, Sp ו-APS יורדים, ו-APC עולה (מ-${dec(c1 / yd1)} ל-${dec(c2 / yd2)}).`,
      },
      bookletChoices(r, facts),
    );
  });
}

/* ---------- statements without numbers ---------- */

type Sign = 1 | -1;
type Var = { up: string; down: string };

/**
 * Two quantities whose sum has a known sign s. "If X has sign a, necessarily Y
 * has sign b" holds only when a is opposite to s and b equals s. "If X has
 * sign a, Y may have sign b" fails only when both a and b are opposite to s.
 */
export function statementTruth(kind: "must" | "may", a: Sign, b: Sign, s: Sign) {
  return kind === "must" ? a === -s && b === s : !(a === -s && b === -s);
}

const SIGN_VARS = {
  budget: { up: "תקציב הממשלה מצוי בעודף", down: "תקציב הממשלה מצוי בגירעון" },
  trade: { up: "קיים במשק עודף יבוא", down: "קיים במשק עודף יצוא" },
  exports: { up: "קיים במשק עודף יצוא", down: "קיים במשק עודף יבוא" },
  investment: { up: "ההשקעה המקומית הנקייה חיובית", down: "ההשקעה המקומית הנקייה קטנה מ-0" },
} satisfies Record<string, Var>;

const SIGN_CASES = [
  { text: "החיסכון האישי גדול מההשקעה הנקייה במשק, וכל רווחי הפירמות חולקו", s: -1 as Sign, x: "budget", y: "trade", why: "SP > I ו-SB = 0, ולכן SG + (IM − EX) = I − SP שלילי" },
  { text: "ההשקעה המקומית הנקייה גדולה מהחיסכון האישי, והפירמות חילקו את כל רווחיהן", s: 1 as Sign, x: "budget", y: "trade", why: "I > SP ו-SB = 0, ולכן SG + (IM − EX) = I − SP חיובי" },
  { text: "ההשקעה המקומית בבניינים, בציוד ובמלאי הייתה קטנה מסך החיסכון האישי והחיסכון העסקי", s: -1 as Sign, x: "budget", y: "trade", why: "I < SP + SB, ולכן SG + (IM − EX) שלילי" },
  { text: "ההשקעה המקומית הנקייה גדולה מסכום החיסכון האישי והחיסכון העסקי", s: 1 as Sign, x: "budget", y: "trade", why: "I > SP + SB, ולכן SG + (IM − EX) חיובי" },
  { text: "התוצר הלאומי הנקי גבוה מסכום הצריכה הפרטית והצריכה הציבורית", s: 1 as Sign, x: "investment", y: "exports", why: "Y − C − G = SP + SB + SG = I − (IM − EX) חיובי, כלומר I + (EX − IM) חיובי" },
] as const;

function signs(rng: Rng): SessionQuestion {
  const c = pick(SIGN_CASES, rng);
  const s = c.s;
  const X: Var = SIGN_VARS[c.x];
  const Y: Var = SIGN_VARS[c.y];
  const say = (v: Var, sign: Sign) => (sign > 0 ? v.up : v.down);
  const trues: [string, SlipId][] = [];
  const falses: [string, SlipId][] = [];
  for (const [P, Q] of [
    [X, Y],
    [Y, X],
  ] as const) {
    for (const a of [1, -1] as Sign[]) {
      for (const b of [1, -1] as Sign[]) {
        const must = `אם ידוע כי ${say(P, a)}, הרי שבהכרח ${say(Q, b)}.`;
        (statementTruth("must", a, b, s) ? trues : falses).push([must, "necessarily"]);
        if (!statementTruth("may", a, b, s)) falses.push([`אם ידוע כי ${say(P, a)}, ייתכן כי ${say(Q, b)}.`, "necessarily"]);
      }
    }
    for (const b of [1, -1] as Sign[]) falses.push([`בהכרח ${say(Q, b)}.`, "necessarily"]);
  }
  return question(
    {
      id: "l1-signs",
      lessonId: L1,
      topic: "בהכרח, בלי מספרים",
      prompt: `במשק פתוח ידוע כי בשנה מסוימת ${c.text}. ${pick(["איזו מהטענות הבאות היא הנכונה ביותר?", "על סמך נתון זה ניתן להגיע למסקנה כי באותה שנה –", "איזה מהמשפטים הבאים הוא הנכון ביותר?"], rng)}`,
      explanation: `מיצירת ההון: I = SP + SB + SG + (IM − EX). כאן ${c.why}. כשסכום של שני גדלים ${s < 0 ? "שלילי" : "חיובי"} ואחד מהם ${s < 0 ? "חיובי" : "שלילי"}, השני חייב להיות ${s < 0 ? "שלילי" : "חיובי"}. אם אחד מהם ${s < 0 ? "שלילי" : "חיובי"}, השני יכול להיות כל דבר, ולכן אז "בהכרח" לא נכון ו"ייתכן" כן. הטענות הנכונות בהכרח: ${trues.map(([t]) => t).join(" ")}`,
    },
    statementChoices(rng, trues, falses),
  );
}

function savingSign(rng: Rng): SessionQuestion {
  const importsBig = rng() < 0.5;
  const subject = importsBig ? "עודף היבוא גדול מההשקעה הנקייה במשק" : "ההשקעה הנקייה במשק גדולה מעודף היבוא";
  const right = importsBig ? "החיסכון של המשק שלילי." : "החיסכון של המשק חיובי.";
  const pool: [string, SlipId][] = [
    [importsBig ? "החיסכון של המשק חיובי." : "החיסכון של המשק שלילי.", "in-vs-of"],
    ["החיסכון הציבורי במשק שלילי.", "necessarily"],
    ["החיסכון האישי במשק שלילי.", "necessarily"],
    ["החיסכון העסקי גדול מהחיסכון האישי.", "plain-statement"],
    ["תקציב הממשלה בהכרח מצוי בגירעון.", "necessarily"],
  ];
  return question(
    {
      id: "l1-saving-sign",
      lessonId: L1,
      topic: "החיסכון של המשק",
      prompt: `על פי נתוני החשבונאות הלאומית של משק פתוח, ${subject}. מכאן ש-`,
      explanation: `החיסכון של המשק = SP + SB + SG = I − (IM − EX). ${importsBig ? "כשעודף היבוא גדול מ-I, ההפרש שלילי" : "כש-I גדולה מעודף היבוא, ההפרש חיובי"}. על כל חיסכון בנפרד אי אפשר לדעת דבר.`,
    },
    statementChoices(rng, [[right, "in-vs-of"]], pool),
  );
}

function closedEconomy(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const tn = pick(steps(100, 600, 50), r);
    const c = pick(steps(300, 1500, 50), r);
    const g = pick(steps(200, 900, 50), r);
    const sp = pick(steps(100, 800, 50), r);
    const yd = c + sp;
    const y = yd + tn;
    const inv = y - c - g;
    const sg = tn - g;
    if (inv <= 0 || sg === 0) return null;
    const facts = [
      fact("התוצר הלאומי הנקי", y, [[yd, "yd-formula"], [c + g, "y-from-uses"], [y + g, "calc"]], stated, true),
      fact("ההשקעה הנקייה במשק", inv, [[sp, "in-vs-of"], [sp + sg - g, "calc"], [inv + tn, "calc"]], stated, true),
      fact("ההכנסה הפנויה", yd, [[y, "yd-formula"], [c, "yd-formula"], [yd - tn, "yd-formula"]], stated, true),
      budget(sg, [[g, "budget-calc"]]),
    ];
    return question(
      {
        id: "l1-closed",
        lessonId: L1,
        topic: "משק סגור",
        prompt: `מתוך מאזני החשבונאות הלאומית של משק סגור לשנת ${year(r)} עולה כי המסים נטו שגבתה הממשלה הם ${money(tn)}, הפירמות חילקו את כל הרווחים ולא היה פחת. הצריכה הפרטית היא ${money(c)}, הצריכה הציבורית ${money(g)} והחיסכון האישי ${money(sp)}. ${ask(r)}`,
        explanation: `YD = C + SP = ${money(yd)}. Y = YD + TN = ${money(y)}. במשק סגור Y = C + G + I, ולכן I = ${money(inv)}. SG = TN − G = ${money(sg)} (${budgetText(sg)}). בדיקה: SP + SG = ${money(sp + sg)} = I.`,
        reports: threeReports({ y, c, g, inv, sp, sb: 0, sg, tn, surplus: 0 }, [
          ["BD", `בתקציב: BD = G − TN = ${money(-sg)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["I", `ביצירת הון במשק סגור: I = SP + SG = ${money(inv)}.`],
          ["Y", `במקורות ושימושים: Y = C + G + I = ${money(y)}.`],
        ]),
      },
      bookletChoices(r, facts),
    );
  });
}

/** Five figures in ascending order, one of them right. */
function numberChoices(rng: Rng, value: number, wrongs: W[], suffix = ""): Built {
  const pool = uniqueWrongs(
    String(value),
    shuffleWith(wrongs, rng)
      .filter(([v]) => Number.isFinite(v) && v !== value)
      .map(([v, slip]) => ({ text: String(v), slip })),
  );
  for (let step = 1; pool.length < 4; step += 1) {
    const v = value + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 1000;
    if (!pool.some((p) => p.text === String(v))) pool.push({ text: String(v), slip: "calc" });
  }
  const options = [{ v: value, slip: null as SlipId | null }, ...pool.slice(0, 4).map((p) => ({ v: Number(p.text), slip: p.slip }))].sort((a, b) => a.v - b.v);
  return {
    choices: options.map((o) => `${o.v < 0 ? `-${money(-o.v)}` : money(o.v)}${suffix}`),
    answer: options.findIndex((o) => o.slip === null),
    slips: options.map((o) => o.slip),
  };
}

function nationalIncomeNumber(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const wages = pick(steps(1000, 4000, 100), r);
    const rents = pick(steps(200, 900, 100), r);
    const dividends = pick(steps(200, 800, 100), r);
    const sb = pick(steps(100, 700, 100), r);
    const corpTax = pick(steps(100, 500, 100), r);
    const incomeTax = pick(steps(200, 900, 100), r);
    const y = wages + rents + dividends + sb + corpTax;
    return question(
      {
        id: "l1-national-income-number",
        lessonId: L1,
        topic: "הכנסה לאומית",
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק בשנת ${year(r)}: ${dataLine([
          ["תשלומי שכר (מגזר פרטי וציבורי)", wages],
          ["רנטות וריביות", rents],
          ["דיבידנד (רווחים מחולקים)", dividends],
          ["חיסכון עסקי (רווחים שלא חולקו)", sb],
          ["מס חברות", corpTax],
          ["מס הכנסה", incomeTax],
        ])}. ידוע כי במשק זה לא קיים פחת ואין מסים עקיפים. מנתונים אלו ניתן לקבוע כי ההכנסה הלאומית היא:`,
        explanation: `הכנסה לאומית = שכר + רנטות וריביות + דיבידנד + רווחים שלא חולקו + מס חברות = ${money(wages)} + ${money(rents)} + ${money(dividends)} + ${money(sb)} + ${money(corpTax)} = ${money(y)}. מס הכנסה משולם מתוך השכר, ולכן לא מוסיפים אותו שוב.`,
      },
      numberChoices(r, y, [
        [y + incomeTax, "income-items"],
        [y - corpTax, "tn-corp"],
        [y - sb, "income-items"],
        [y - dividends, "income-items"],
        [y - wages * 0 + incomeTax - corpTax, "income-items"],
      ]),
    );
  });
}

function householdSaving(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const wages = pick(steps(80000, 200000, 5000), r);
    const rentIn = pick([0, 0, 25000, 50000], r);
    const capital = pick([-30000, -10000, 9000, 10000, 25000], r);
    const allowances = pick([0, 2000, 5500, 8000], r);
    const principal = pick(steps(2000, 30000, 500), r);
    const interest = pick(steps(1000, 30000, 500), r);
    const stocks = pick(steps(10000, 85000, 5000), r);
    const food = pick(steps(50000, 140000, 5000), r);
    const yd = wages + rentIn + capital + allowances;
    const c = food + interest;
    const sp = yd - c;
    if (sp === 0) return null;
    const items = [
      `הכנסות המשפחה משכר נטו: ${money(wages)} ש"ח`,
      rentIn ? `הכנסה נטו בגין השכרת נכס: ${money(rentIn)} ש"ח` : "",
      capital > 0 ? `רווחי הון בגין השקעה שביצעה בתחילת השנה: ${money(capital)} ש"ח` : `הפסדי הון בגין השקעה שביצעה בתחילת השנה: ${money(-capital)} ש"ח`,
      allowances ? `קצבאות שקיבלה המשפחה מביטוח לאומי: ${money(allowances)} ₪` : "",
      `החזר קרן משכנתא: ${money(principal)} ש"ח`,
      `תשלומי ריבית על הלוואות (כולל המשכנתא): ${money(interest)} ש"ח`,
      `רכישת מניות ואגרות חוב: ${money(stocks)} ש"ח`,
      `רכישת מזון, ביגוד וחינוך: ${money(food)} ש"ח`,
    ].filter(Boolean);
    const fam = family(r);
    const yr = year(r);
    return question(
      {
        id: "l2-household-saving",
        lessonId: L2,
        topic: "הכנסה פנויה וצריכה",
        prompt: `להלן מספר נתונים כפי שנמסרו על ידי משפחת ${fam} עבור שנת ${yr}: ${items.join(", ")}. על פי נתונים אלו בלבד, מהו גודלו של החיסכון האישי של משפחת ${fam} בשנת ${yr}?`,
        explanation: `YD = שכר${rentIn ? " + שכירות" : ""} ${capital > 0 ? "+ רווחי הון" : "− הפסדי הון"}${allowances ? " + קצבאות" : ""} = ${money(yd)}. C = מזון, ביגוד וחינוך + ריבית = ${money(c)}. קרן המשכנתא, מניות ואגרות חוב לא נכנסות לצריכה. SP = YD − C = ${money(sp)}.`,
      },
      numberChoices(r, sp, [
        [sp - principal, "c-not-final"],
        [sp - stocks, "c-not-final"],
        [sp + interest, "interest-c"],
        [sp - 2 * capital, capital < 0 ? "capital-loss" : "income-missing"],
        [sp - allowances, "income-missing"],
        [sp - rentIn, "income-missing"],
      ]),
    );
  });
}

function oneLevel(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const yd = pick(steps(4000, 12000, 100), r);
    const c = pick(steps(3000, 14000, 100), r);
    if (c === yd) return null;
    const above = c > yd;
    const trues: [string, SlipId][] = above
      ? [["הנטייה הממוצעת לחסוך של המשפחה שלילית (קטנה מ-0).", "sign"], ["הנטייה הממוצעת לצרוך של המשפחה גדולה מ-1.", "sign"]]
      : [["הנטייה הממוצעת לצרוך של המשפחה קטנה מ-1.", "sign"], ["הנטייה הממוצעת לחסוך של המשפחה חיובית.", "sign"]];
    const falses: [string, SlipId][] = [
      ["הנטייה השולית לצרוך של המשפחה גדולה מ-1.", "avg-vs-marginal"],
      ["הנטייה השולית לחסוך של המשפחה שלילית (קטנה מ-0).", "avg-vs-marginal"],
      ["הנטייה השולית לצרוך של המשפחה והנטייה השולית לחסוך של משפחה זו אינן מסתכמות ל-1.", "consume-vs-save"],
      ["הנטייה הממוצעת לצרוך של המשפחה והנטייה הממוצעת לחסוך של משפחה זו אינן מסתכמות ל-1.", "consume-vs-save"],
      [above ? "הנטייה הממוצעת לצרוך של המשפחה קטנה מ-1." : "הנטייה הממוצעת לחסוך של המשפחה שלילית (קטנה מ-0).", "sign"],
    ];
    return question(
      {
        id: "l2-one-level",
        lessonId: L2,
        topic: "נטיות ברמת הכנסה אחת",
        prompt: `ידועים הנתונים הבאים ביחד למשפחת ${family(r)}: הכנסה פנויה: ${money(yd)} ₪, צריכה פרטית: ${money(c)} ₪. לאור נתונים אלה, איזו מהטענות הבאות היא הנכונה ביותר?`,
        explanation: `APC = C / Yd = ${money(c)} / ${money(yd)} = ${dec(Math.round((c / yd) * 100) / 100)}, ו-APS = 1 − APC. ${above ? "הצריכה גבוהה מההכנסה, ולכן APC גדולה מ-1 ו-APS שלילית." : "הצריכה נמוכה מההכנסה, ולכן APC קטנה מ-1 ו-APS חיובית."} מרמה אחת אי אפשר לחשב נטייה שולית, ונטיות שוליות תמיד בין 0 ל-1 ומשלימות ל-1.`,
      },
      statementChoices(r, trues, falses),
    );
  });
}

function twoLevelStatements(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const linear = r() < 0.5;
    const yd1 = pick(steps(3000, 9000, 500), r);
    const delta = pick([1000, 2000, 2600, 3000], r);
    // Not 0.5: there MPC equals MPS, and "MPS is 0.5" would be true.
    const mpc = pick([4, 6, 7, 8, 9], r) / 10;
    const apc1 = pick([80, 90, 110, 120, 140, 150, 154], r) / 100;
    const c1 = Math.round(yd1 * apc1);
    const dc = Math.round(delta * mpc);
    const c2 = c1 + dc;
    const yd2 = yd1 + delta;
    if (Math.abs(dc / delta - mpc) > 1e-9 || mpc >= c1 / yd1 || c1 % 10 !== 0) return null;
    const apcA = c1 / yd1;
    const apcB = c2 / yd2;
    const bothAbove = apcA > 1 && apcB > 1;
    const bothBelow = apcA < 1 && apcB < 1;
    const trues: [string, SlipId][] = [[`הנטייה השולית לצרוך של המשפחה היא ${dec(mpc)}${bothAbove ? " ובתחום ההכנסות הרלבנטי הנטייה הממוצעת לצרוך היא גדולה מ-1" : ""}.`, "calc"]];
    if (bothAbove) trues.push(["הנטייה הממוצעת לצרוך של המשפחה גבוהה מ-1 בתחום ההכנסות הרלבנטי.", "sign"], ["הנטייה הממוצעת לחסוך שלילית.", "sign"]);
    if (mpc > 0.5) trues.push(["הנטייה השולית לחסוך של המשפחה נמוכה מהנטייה השולית לצרוך.", "consume-vs-save"]);
    const falses: [string, SlipId][] = [
      [`הנטייה השולית לחסוך היא ${dec(mpc)}.`, "consume-vs-save"],
      [`הנטייה השולית לצרוך של המשפחה היא ${dec(1 - mpc)}.`, "consume-vs-save"],
      ["הנטייה השולית לצרוך של המשפחה היא גדולה מ-1.", "avg-vs-marginal"],
      ["הנטייה השולית לחסוך של המשפחה היא שלילית.", "sign"],
      ["הנטייה הממוצעת לצרוך של המשפחה עולה ככל שההכנסה הפנויה עולה.", "arrows"],
      [`הנטייה הממוצעת לצרוך קבועה ו${apcA > 1 ? "גבוהה" : "נמוכה"} מ-1.`, "arrows"],
      ...(linear ? [["הנטייה השולית לחסוך של המשפחה עולה ככל שההכנסה הפנויה עולה.", "linear-vs-decreasing"] as [string, SlipId]] : []),
      ...(bothBelow ? [["הנטייה הממוצעת לחסוך שלילית.", "sign"] as [string, SlipId]] : []),
      ...(mpc < 0.5 ? [["הנטייה השולית לחסוך של המשפחה נמוכה מהנטייה השולית לצרוך.", "consume-vs-save"] as [string, SlipId]] : []),
    ];
    return question(
      {
        id: "l2-two-level-statements",
        lessonId: L2,
        topic: "נטיות משתי רמות הכנסה",
        prompt: `לגבי משפחת ${family(r)} ידועים הנתונים הבאים${linear ? ": פונקציית הצריכה של המשפחה היא ליניארית." : ":"} כאשר ההכנסה הפנויה של המשפחה היא ${money(yd1)} ₪, רמת הצריכה הפרטית שלה היא ${money(c1)} ₪ וכאשר ההכנסה הפנויה של המשפחה היא ${money(yd2)} ₪, רמת הצריכה הפרטית שלה היא ${money(c2)} ₪. על סמך נתונים אלה, מה ניתן לומר על המשפחה?`,
        explanation: `MPC = ΔC / ΔYd = ${money(dc)} / ${money(delta)} = ${dec(mpc)}, ולכן MPS = ${dec(1 - mpc)}. APC = ${dec(Math.round(apcA * 100) / 100)} ברמה הראשונה ו-${dec(Math.round(apcB * 100) / 100)} בשנייה: היא יורדת כשההכנסה עולה. ${bothAbove ? "בשתי הרמות הצריכה גבוהה מההכנסה, ולכן בתחום הרלבנטי APC גדולה מ-1 ו-APS שלילית." : ""}`,
      },
      statementChoices(r, trues, falses),
    );
  });
}

const CONCEPTS = {
  constant: {
    stem: "למשפחה פונקציית צריכה בעלת נטייה שולית לצרוך קבועה בכל רמה של הכנסה פנויה.",
    trues: [
      "הנטייה הממוצעת לצרוך של המשפחה, פוחתת עם העלייה בהכנסה הפנויה.",
      "הנטייה הממוצעת לחסוך של המשפחה עולה עם העלייה בהכנסה הפנויה.",
    ],
    falses: [
      ["עלייה בהכנסה הפנויה של המשפחה בהכרח תקטין את הצריכה הפרטית.", "arrows"],
      ["עלייה בהכנסה הפנויה של המשפחה עשויה להקטין את החיסכון של המשפחה.", "arrows"],
      ["הנטייה הממוצעת לצרוך של המשפחה, גם היא קבועה בכל רמה של הכנסה פנויה.", "avg-vs-marginal"],
      ["הנטייה הממוצעת לחסוך של המשפחה פוחתת עם העלייה בהכנסה הפנויה.", "arrows"],
      ["אם ידוע כי הנטייה השולית לחסוך קבועה, הרי שהחיסכון קבוע בכל רמה של הכנסה פנויה.", "avg-vs-marginal"],
    ],
  },
  decreasing: {
    stem: "למשפחה פונקציית צריכה בעלת נטייה שולית לצרוך הפוחתת עם העלייה בהכנסה הפנויה.",
    trues: ["עלייה בהכנסה הפנויה של המשפחה בהכרח תקטין את הנטייה הממוצעת לצרוך."],
    falses: [
      ["עלייה בהכנסה הפנויה של המשפחה עשויה להקטין את הצריכה הפרטית.", "arrows"],
      ["ייתכן שעלייה בהכנסה הפנויה תקטין את הצריכה של המשפחה.", "arrows"],
      ["עלייה בהכנסה הפנויה של המשפחה בהכרח תקטין את החיסכון האישי.", "arrows"],
      ["עלייה בהכנסה הפנויה של המשפחה בהכרח תקטין את הנטייה הממוצעת לחסוך.", "arrows"],
      ["הנטייה השולית לחסוך של המשפחה פוחתת עם העלייה בהכנסה הפנויה.", "linear-vs-decreasing"],
      ["עלייה בהכנסה הפנויה של המשפחה תגדיל את הנטייה הממוצעת לצרוך של המשפחה.", "arrows"],
      ["ייתכן כי הנטייה השולית לחסוך של המשפחה גבוהה מ-1.", "sign"],
      ["הנטייה השולית לצרוך של המשפחה בהכרח נמוכה מהנטייה השולית לחסוך.", "consume-vs-save"],
    ],
  },
  above: {
    stem: "נתון כי הוצאותיה של משפחה על צריכה פרטית גבוהות מהכנסתה הפנויה של אותה שנה.",
    trues: ["הנטייה הממוצעת לצרוך של המשפחה גדולה מ-1.", "הנטייה הממוצעת לחסוך של המשפחה שלילית."],
    falses: [
      ["המצב המתואר אינו אפשרי משום שלא ניתן להוציא על צריכה פרטית יותר מסכום ההכנסה הפנויה.", "sign"],
      ["הנטייה השולית לצרוך של המשפחה גדולה מ-1.", "avg-vs-marginal"],
      ["עלייה בהכנסה הפנויה של המשפחה בשנה הבאה בהכרח תביא לירידה בנטייה השולית לצרוך.", "linear-vs-decreasing"],
      ["עלייה בהכנסה הפנויה של המשפחה בשנה הבאה עשויה להביא לירידה בצריכה הפרטית.", "arrows"],
      ["הנטייה השולית לחסוך של המשפחה שלילית.", "sign"],
    ],
  },
  general: {
    stem: "",
    trues: [
      "במשק שבו הצריכה הפרטית גבוהה מההכנסה הפנויה, הנטייה הממוצעת לצרוך בהכרח תהיה גדולה מ-1.",
      "אם פונקציות הצריכה של כל המשפחות הן זהות והנטייה השולית לצרוך פוחתת עם עליית ההכנסה, חלוקת הכנסות שוויונית יותר במשק (קיטון באי השוויון) תגרום לעלייה בצריכה במשק.",
    ],
    falses: [
      ["אם ידוע כי הנטייה הממוצעת לצרוך יורדת עם עליית ההכנסה, הרי בהכרח גם הנטייה השולית לצרוך יורדת עם עליית ההכנסה.", "linear-vs-decreasing"],
      ["הצריכה הפרטית עולה עם העלייה בהכנסה, ולפיכך קטן החיסכון האישי עם העלייה בהכנסה.", "arrows"],
      ["ייתכן כי עליה בהכנסה הפנויה תביא לירידה ברמת הצריכה הפרטית.", "arrows"],
      ["אם ידוע כי הנטייה השולית לצרוך קבועה בכל רמות ההכנסה, הרי שבהכרח גם הנטייה הממוצעת לצרוך קבועה בכל רמות ההכנסה.", "avg-vs-marginal"],
      ["אם פונקציות הצריכה של כל המשפחות הן זהות והנטייה השולית לצרוך קבועה, גידול באי השוויון בחלוקת ההכנסות במשק יגרום לירידה בצריכה במשק.", "transfer-rule"],
      ["אם ידוע כי הנטייה השולית לחסוך במשק קבועה, הרי שהחיסכון קבוע בכל רמה של הכנסה פנויה.", "avg-vs-marginal"],
    ],
  },
} as const;

function functionConcepts(rng: Rng): SessionQuestion {
  const key = pick(["constant", "decreasing", "above", "general"] as const, rng);
  const c = CONCEPTS[key];
  const trues = c.trues.map((t): [string, SlipId] => [t, "plain-statement"]);
  const falses = c.falses.map(([t, slip]): [string, SlipId] => [t, slip]);
  const why = {
    constant: "בקו ישר MPC קבוע, אבל APC יורדת כשההכנסה עולה, כי החלק הקבוע מתחלק על הכנסה גדולה יותר. APS עולה. הצריכה והחיסכון עולים שניהם.",
    decreasing: "כש-MPC פוחת, MPS עולה. הצריכה והחיסכון עדיין עולים עם ההכנסה, ו-APC יורדת. נטיות שוליות תמיד בין 0 ל-1.",
    above: "אפשר לצרוך יותר מההכנסה (ממשיכה מחיסכון קודם או מהלוואה). אז APC גדולה מ-1 ו-APS שלילית. על הנטייה השולית אי אפשר לדעת דבר מרמה אחת.",
    general: "C גדולה מ-Yd פירושה APC גדולה מ-1. זהה ופוחת: צמצום אי-שוויון מעלה את הצריכה. זהה וקבוע: חלוקה מחדש לא משנה אותה. הצריכה והחיסכון עולים שניהם עם ההכנסה.",
  }[key];
  return question(
    {
      id: "l2-concepts",
      lessonId: L2,
      topic: key === "decreasing" ? "נטייה שולית פוחתת" : key === "constant" ? "נטייה שולית קבועה" : "פונקציית הצריכה",
      prompt: key === "general" ? "איזה מההיגדים הבאים, המתייחסים לפונקציית הצריכה הפרטית, הוא הנכון ביותר?" : `${c.stem} ${pick(["איזו מהטענות הבאות נכונה?", "איזו מהטענות הבאות נכונה בהכרח?", "לאור נתונים אלו, איזה מבין המשפטים הבאים הוא הנכון ביותר?"], rng)}`,
      explanation: why,
    },
    statementChoices(rng, trues, falses),
  );
}

function nextStep(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const delta = pick([70, 100, 150, 200, 250], r);
    const mpc = pick([5, 6, 7, 8], r) / 10;
    const dc = Math.round(delta * mpc);
    if (dc !== delta * mpc) return null;
    const next = pick([100, 200], r);
    const nc = Math.round(next * mpc);
    const ns = next - nc;
    const decreasing = r() < 0.65;
    const right = decreasing ? `צריכת המשפחה תגדל בפחות מ-${nc} ₪.` : `צריכת המשפחה תגדל ב-${nc} ₪ בדיוק.`;
    const pool: [string, SlipId][] = [
      [`צריכת המשפחה תגדל בפחות מ-${nc} ₪.`, "linear-vs-decreasing"],
      [`צריכת המשפחה תגדל ב-${nc} ₪ בדיוק.`, "linear-vs-decreasing"],
      [`צריכת המשפחה תגדל ביותר מ-${nc} ₪.`, "linear-vs-decreasing"],
      [decreasing ? `החיסכון האישי של המשפחה יגדל בפחות מ-${ns} ₪.` : `החיסכון האישי של המשפחה יגדל ביותר מ-${ns} ₪.`, "linear-vs-decreasing"],
      [`החיסכון האישי של המשפחה יקטן ביותר מ-${ns} ₪.`, "arrows"],
      [`אי אפשר לדעת האם הגידול בחיסכון האישי של המשפחה יהיה ${ns} ₪, או שיהיה קטן או גדול מ-${ns} ₪.`, "linear-vs-decreasing"],
    ];
    const trues: [string, SlipId][] = [[right, "linear-vs-decreasing"], [decreasing ? `החיסכון האישי של המשפחה צפוי לגדול ביותר מ-${ns} ₪.` : `החיסכון האישי של המשפחה צפוי לגדול ב-${ns} ₪.`, "linear-vs-decreasing"]];
    return question(
      {
        id: "l2-next-step",
        lessonId: L2,
        topic: decreasing ? "נטייה שולית פוחתת" : "נטייה שולית קבועה",
        prompt: `${decreasing ? "ידוע כי הנטייה השולית לצרוך של המשפחה קטנה עם הגידול בהכנסה הפנויה שלה" : "פונקציית הצריכה של המשפחה היא ליניארית"}. בשנה האחרונה עלתה הכנסת המשפחה ב-${delta} ₪ והיא הגדילה את צריכתה ב-${dc} ₪. השנה צפויה הכנסת המשפחה לעלות ב-${next} ₪ נוספים. ${pick(["מה צפוי שיקרה לצריכה ו/או לחיסכון האישי של המשפחה?", "בנסיבות המתוארות, איזה מהמשפטים הבאים הוא הנכון ביותר?"], r)}`,
        explanation: `MPC האחרון = ${dc} / ${delta} = ${dec(mpc)}. אילו הוא היה נשאר, מתוך ${next} נוספים ${nc} היו הולכים לצריכה ו-${ns} לחיסכון. ${decreasing ? `כש-MPC פוחת, לצריכה ילך פחות מ-${nc} ולחיסכון יותר מ-${ns}. הצריכה עדיין עולה.` : "בפונקציה ליניארית MPC קבוע, ולכן החלוקה חוזרת בדיוק."}`,
      },
      statementChoices(r, trues, pool.filter(([t]) => !trues.some(([x]) => x === t))),
    );
  });
}

function transfer(rng: Rng): SessionQuestion {
  if (rng() < 0.35) return transferRoman(rng);
  const identical = rng() < 0.85;
  const decreasing = rng() < 0.6;
  const toPoor = rng() < 0.65;
  const setup = !identical
    ? "לפרטים במשק פונקציות צריכה שונות זו מזו"
    : `לכל הפרטים במשק פונקציות צריכה זהות והנטייה השולית לצרוך ${decreasing ? "פוחתת עם עליית ההכנסה" : "קבועה"}`;
  const action = toPoor
    ? "הממשלה שוקלת פעולה שתביא ליתר שוויון בחלוקת ההכנסה במשק (למשל הטלת מסים על האוכלוסייה העשירה ומתן הסכום הזה כתשלומי העברה לאוכלוסייה הענייה)"
    : "הממשלה שוקלת פעולה שתגדיל את אי השוויון בחלוקת ההכנסה במשק (למשל הקטנת תשלומי ההעברה לאוכלוסייה הענייה והפחתת מסים לאוכלוסייה העשירה)";
  const options = {
    down: toPoor ? "הצריכה הפרטית תקטן כאשר תגדל מידת השוויון בחלוקת ההכנסה במשק." : "הצריכה הפרטית תקטן כאשר יגדל אי השוויון בחלוקת ההכנסה במשק.",
    up: toPoor ? "הצריכה הפרטית תגדל כאשר תגדל מידת השוויון בחלוקת ההכנסה במשק." : "הצריכה הפרטית תגדל כאשר יגדל אי השוויון בחלוקת ההכנסה במשק.",
    same: "שינוי באי השוויון בחלוקת ההכנסה לא ישפיע על גודלה של הצריכה הפרטית.",
    unknown: "אין מספיק נתונים כדי לקבוע מה תהיה השפעת השינוי באי השוויון בחלוקת ההכנסה על גודלה של הצריכה הפרטית.",
    bad: "פעולות מעין אלה אינן טובות למשק, שכן עלייה בצריכה הפרטית תגרום לירידה בהשקעה.",
  };
  const key = !identical ? "unknown" : !decreasing ? "same" : toPoor ? "up" : "down";
  const right = options[key];
  return question(
    {
      id: "l2-transfer",
      lessonId: L2,
      topic: "העברת הכנסות",
      prompt: `ידוע כי המשק מצוי בשיווי משקל באבטלה וכי ${setup}. ${action}. מה תהיה השפעת פעולות כאלה על הצריכה הפרטית, ברמת התוצר הלאומי הקיימת במשק?`,
      explanation: `סדר הבדיקה: האם הפונקציות זהות, אחר כך קבועה או פוחתת, ואחר כך כיוון ההעברה. ${!identical ? "הפונקציות לא זהות, ולכן אי אפשר לדעת." : !decreasing ? "זהות וקבועה: מה שצד אחד מוריד, הצד השני מוסיף. הסך לא משתנה." : toPoor ? "זהות ופוחתת: לעני MPC גבוה מלעשיר. מעשיר לעני, העני מוסיף יותר ממה שהעשיר מוריד, והצריכה עולה." : "זהות ופוחתת: מעני לעשיר, העני מוריד יותר ממה שהעשיר מוסיף, והצריכה יורדת."}`,
    },
    singleChoices(rng, right, Object.entries(options).filter(([k]) => k !== key).map(([, t]): [string, SlipId] => [t, "transfer-rule"])),
  );
}

function transferRoman(rng: Rng): SessionQuestion {
  const pool = [
    { text: "כאשר לכל הפרטים פונקציית צריכה זהה המקיימת נטייה שולית לצרוך קבועה, חלוקת הכנסות שוויונית יותר בהכרח תגדיל את הצריכה במשק.", ok: false },
    { text: "כאשר לכל הפרטים פונקציית צריכה ליניארית, חלוקת הכנסות שוויונית יותר לא תשנה את הצריכה במשק.", ok: false },
    { text: "כאשר לכל הפרטים פונקציית צריכה זהה המקיימת נטייה שולית לצרוך פוחתת, חלוקת הכנסות שוויונית יותר עלולה להקטין את הצריכה במשק.", ok: false },
    { text: "כאשר לכל הפרטים פונקציית צריכה זהה המקיימת נטייה שולית לצרוך קבועה, חלוקת הכנסות שוויונית יותר לא תשנה את הצריכה במשק.", ok: true },
    { text: "כאשר לכל הפרטים פונקציית צריכה זהה המקיימת נטייה שולית לצרוך פוחתת, חלוקת הכנסות שוויונית יותר תגדיל את הצריכה במשק.", ok: true },
    { text: "כאשר לפרטים פונקציות צריכה שונות, אי אפשר לדעת מה תעשה חלוקת הכנסות שוויונית יותר לצריכה במשק.", ok: true },
    { text: "כאשר לכל הפרטים פונקציית צריכה זהה המקיימת נטייה שולית לצרוך פוחתת, גידול באי השוויון יגדיל את הצריכה במשק.", ok: false },
  ];
  const three = shuffleWith(pool, rng).slice(0, 3);
  const ok = three.map((s) => s.ok);
  const romans = ["I", "II", "III"];
  const label = (set: number[]) =>
    set.length === 3 ? "כל הטענות נכונות." : set.length === 0 ? "אף טענה אינה נכונה." : set.length === 1 ? `רק טענה ${romans[set[0]]} נכונה.` : `רק טענות ${romans[set[0]]} ו-${romans[set[1]]} נכונות.`;
  const truthSet = [0, 1, 2].filter((i) => ok[i]);
  const all = [[0, 1, 2], [], [0], [1], [2], [0, 1], [0, 2], [1, 2]];
  const right = label(truthSet);
  const wrong = shuffleWith(all.map(label).filter((t) => t !== right), rng).slice(0, 4);
  const options = [right, ...wrong].sort((a, b) => all.findIndex((s) => label(s) === a) - all.findIndex((s) => label(s) === b));
  return question(
    {
      id: "l2-transfer",
      lessonId: L2,
      topic: "העברת הכנסות",
      prompt: `להלן מספר טענות – ${three.map((s, i) => `${romans[i]}. ${s.text}`).join(" ")} איזו מהתשובות הבאות נכונה?`,
      explanation: `זהות וקבועה: חלוקה מחדש לא משנה את הצריכה. זהות ופוחתת: צמצום אי-שוויון מגדיל את הצריכה, וגידול באי-שוויון מקטין אותה. פונקציות שונות: אי אפשר לדעת. ${three.map((s, i) => `טענה ${romans[i]} ${s.ok ? "נכונה" : "שגויה"}.`).join(" ")}`,
    },
    { choices: options, answer: options.indexOf(right), slips: options.map((o) => (o === right ? null : "transfer-rule")) },
  );
}

/* ---------- lesson 3: the Keynesian model ---------- */

const L3 = "keynes";
const ECONOMIES = ["התוצר", "המכפילים", "כרמית", "מבקשים ומקבלים", "השקדייה", "הצמיחה", "הביקושים"];
const r2 = (value: number) => Math.round(value * 100) / 100;
const tenths = (value: number) => Number.isInteger(r2(value) * 10);
const K: Record<string, number> = { "0.5": 2, "0.6": 2.5, "0.75": 4, "0.8": 5, "0.9": 10 };

type Economy = { a: number; mpc: number; i0: number; mpi: number; g: number; t: number; balanced: boolean; y: number; c: number; inv: number; k: number };

/** A small closed economy whose equilibrium comes out in whole numbers. */
function drawEconomy(r: Rng): Economy | null {
  const mpc = pick([0.5, 0.6, 0.7, 0.75, 0.8], r);
  const mpi = pick([0, 0, 0.1, 0.15, 0.2], r);
  const mpe = r2(mpc + mpi);
  const k = K[String(mpe)];
  if (!k) return null;
  const a = pick(steps(50, 600, 10), r);
  const i0 = pick(steps(50, 400, 10), r);
  const g = pick(steps(50, 400, 10), r);
  const balanced = r() < 0.35;
  const t = balanced ? g : pick(steps(0, 300, 50), r);
  const auto = a - mpc * t + i0 + g;
  const y = r2(auto * k);
  const c = r2(a + mpc * (y - t));
  const inv = r2(i0 + mpi * y);
  if (!Number.isInteger(y) || !Number.isInteger(c) || !Number.isInteger(inv) || y <= 0 || c <= 0) return null;
  return { a, mpc, i0, mpi, g, t, balanced, y, c, inv, k };
}

function economyText(e: Economy, r: Rng) {
  const lines = [
    `C = ${money(e.a)} + ${dec(e.mpc)}Yd`,
    e.mpi ? `I = ${money(e.i0)} + ${dec(e.mpi)}Y` : `I = ${money(e.i0)}`,
    `G = ${money(e.g)}`,
    ...(e.balanced ? [] : [`T = ${money(e.t)}`]),
  ];
  return `לפניך נתונות פונקציות הביקושים במשק "${pick(ECONOMIES, r)}": ${lines.join(", ")}.${e.balanced ? " ידוע כי הממשלה במשק זה שומרת על תקציב מאוזן (הצריכה הציבורית שווה למסים)." : ""}`;
}

function economySolution(e: Economy) {
  const auto = r2(e.a - e.mpc * e.t + e.i0 + e.g);
  return `שלב 1: C = ${money(e.a)} + ${dec(e.mpc)}(Y − ${money(e.t)}) = ${money(r2(e.a - e.mpc * e.t))} + ${dec(e.mpc)}Y. שלב 2: AD = ${money(auto)} + ${dec(r2(e.mpc + e.mpi))}Y. שלב 3: Y = AD, ולכן Y* = ${money(auto)} ÷ ${dec(r2(1 - e.mpc - e.mpi))} = ${money(e.y)}. שלב 4: C = ${money(e.c)}, I = ${money(e.inv)}. בדיקה: C + I + G = ${money(e.c + e.inv + e.g)}.`;
}

function kEquilibrium(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const e = drawEconomy(r);
    if (!e) return null;
    const noTaxY = r2((e.a + e.i0 + e.g) * e.k);
    const noMpiY = r2((e.a - e.mpc * e.t + e.i0 + e.g) / (1 - e.mpc));
    const facts = [
      fact("התוצר בשיווי משקל במשק", e.y, [[noTaxY, "keynes-tax"], [noMpiY, "keynes-mpi"], [r2(e.y - e.g), "calc"]], stated, true),
      fact("הצריכה הפרטית", e.c, [[r2(e.a + e.mpc * e.y), "keynes-tax"], [e.a, "keynes-induced"], [r2(e.c + e.mpc * e.t * 2), "keynes-tax"]], stated, true),
      fact("ההשקעה", e.inv, [[e.i0 === e.inv ? e.inv + e.g : e.i0, "keynes-mpi"], [r2(e.i0 + e.mpi * noTaxY), "keynes-tax"]], stated, true),
    ];
    return question(
      {
        id: "l3-equilibrium",
        lessonId: L3,
        topic: "תוצר שיווי משקל",
        prompt: `${economyText(e, r)} ${pick(["איזו מהטענות הבאות נכונה?", "בנסיבות המתוארות, איזה מההיגדים הבאים הוא הנכון ביותר?"], r)}`,
        explanation: economySolution(e),
      },
      bookletChoices(r, facts),
    );
  });
}

const gapName = (inflation: boolean) => (inflation ? "פער אינפלציוני" : "פער דפלציוני");

function kGaps(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const e = drawEconomy(r);
    if (!e) return null;
    const gap = pick(steps(10, 200, 10), r);
    const inflation = r() < 0.35;
    const outputGap = r2(gap * e.k);
    const yf = inflation ? e.y - outputGap : e.y + outputGap;
    if (!Number.isInteger(outputGap) || yf <= 0) return null;
    const right = inflation
      ? `ברמת תוצר של תעסוקה מלאה קיים במשק פער אינפלציוני בגובה ${money(gap)}.`
      : `במשק פער תוצר של ${money(outputGap)} וברמת תוצר של תעסוקה מלאה קיים במשק פער דפלציוני של ${money(gap)}.`;
    const wrong: [string, SlipId][] = [
      [inflation ? `ברמת תוצר של תעסוקה מלאה קיים במשק פער דפלציוני בגובה ${money(gap)}.` : `במשק פער תוצר של ${money(outputGap)} וברמת תוצר של תעסוקה מלאה קיים פער אינפלציוני של ${money(gap)}.`, "gap-type"],
      [`ברמת תוצר של תעסוקה מלאה קיים במשק ${gapName(inflation)} בגובה ${money(outputGap)}.`, "gap-size"],
      ["המשק נמצא בשיווי משקל בתעסוקה מלאה.", "gap-type"],
      [`במשק פער תוצר של ${money(r2(outputGap * 1.2))} וברמת תוצר של תעסוקה מלאה קיים ${gapName(inflation)} של ${money(r2(gap * 1.2))}.`, "calc"],
      [`ברמת תוצר של תעסוקה מלאה קיים במשק ${gapName(inflation)} בגובה ${money(r2(outputGap * (1 - 1 / e.k) + gap))}.`, "gap-size"],
    ];
    return question(
      {
        id: "l3-gaps",
        lessonId: L3,
        topic: "תעסוקה מלאה ופערים",
        prompt: `${economyText(e, r)} ידוע שהתוצר של תעסוקה מלאה במשק זה הוא ${money(yf)}. איזו מהטענות הבאות היא הנכונה ביותר?`,
        explanation: `${economySolution(e)} Yf = ${money(yf)}. ${inflation ? `Y* גבוה מ-Yf: עודף ביקוש. פער אינפלציוני = (${money(e.y)} − ${money(yf)}) ÷ ${dec(e.k)} = ${money(gap)}.` : `Y* נמוך מ-Yf: שיווי משקל באבטלה. פער תוצר = ${money(outputGap)}, ופער דפלציוני = ${money(outputGap)} ÷ ${dec(e.k)} = ${money(gap)}.`} המכפיל: k = 1 ÷ (1 − ${dec(r2(e.mpc + e.mpi))}) = ${dec(e.k)}.`,
      },
      singleChoices(r, right, wrong.filter(([t]) => t !== right)),
    );
  });
}

function kSummaryGap(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const mpe = pick([0.5, 0.6, 0.75, 0.8, 0.9], r);
    const k = K[String(mpe)];
    const gap = pick(steps(20, 300, 20), r);
    const og = r2(gap * k);
    const yf = pick(steps(1000, 8000, 500), r);
    const inflation = r() < 0.5;
    const ys = inflation ? yf + og : yf - og;
    if (!Number.isInteger(og) || ys <= 0) return null;
    const say = (actual: number, infl: boolean, size: number) => `רמת התוצר בפועל תהיה ${money(actual)} וברמת התוצר של תעסוקה מלאה קיים ${gapName(infl)} בגודל ${money(size)}.`;
    const actual = inflation ? yf : ys;
    const right = say(actual, inflation, gap);
    const wrong: [string, SlipId][] = [
      [say(inflation ? ys : yf, inflation, gap), "actual-output"],
      [say(actual, !inflation, gap), "gap-type"],
      [say(inflation ? ys : yf, !inflation, gap), "gap-type"],
      [say(actual, inflation, og), "gap-size"],
      ["המשק יהיה מצוי בשיווי משקל בתעסוקה מלאה.", "gap-type"],
    ];
    return question(
      {
        id: "l3-summary-gap",
        lessonId: L3,
        topic: "תעסוקה מלאה ופערים",
        prompt: `במשק סגור ידועים הנתונים הבאים: רמת התוצר הלאומי של שיווי משקל: ${money(ys)}, רמת התוצר של תעסוקה מלאה: ${money(yf)}. הנטייה השולית להוציא מתוך התוצר הלאומי: ${dec(mpe)}. בהתייחס לנתונים אלה, איזה מההיגדים הבאים הוא הנכון ביותר?`,
        explanation: `k = 1 ÷ (1 − ${dec(mpe)}) = ${dec(k)}. ${inflation ? `Y* גבוה מ-Yf: עודף ביקוש. התוצר בפועל לא יכול לעבור את Yf, ולכן הוא ${money(yf)} והמחירים עולים. פער אינפלציוני = ${money(og)} ÷ ${dec(k)} = ${money(gap)}.` : `Y* נמוך מ-Yf: שיווי משקל באבטלה, והתוצר בפועל ${money(ys)}. פער דפלציוני = ${money(og)} ÷ ${dec(k)} = ${money(gap)}.`}`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

function propensities(r: Rng) {
  const mpc = pick([0.5, 0.6, 0.7, 0.75, 0.8], r);
  const mpi = pick([0, 0, 0.1, 0.15, 0.2, 0.3], r);
  const k = K[String(r2(mpc + mpi))];
  return k ? { mpc, mpi, k } : null;
}

type Form = boolean | "plural";

function changeFact(subject: string, value: number, wrongs: W[], form: Form = false): Fact {
  const [up, down, none] =
    form === "plural" ? ["יגדלו", "יקטנו", "לא ישתנו"] : form ? ["תגדל", "תקטן", "לא תשתנה"] : ["יגדל", "יקטן", "לא ישתנה"];
  const say = (v: number) => (v === 0 ? `${subject} ${none}` : `${subject} ${v > 0 ? up : down} ב־${money(Math.abs(v))}`);
  const right = say(value);
  return { right, subject, wrong: uniqueWrongs(right, wrongs.filter(([v]) => Number.isFinite(v) && tenths(v)).map(([v, slip]) => ({ text: say(r2(v)), slip }))) };
}

function kSpending(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = propensities(r);
    if (!p) return null;
    const dg = pick(steps(20, 200, 10), r);
    const dy = r2(dg * p.k);
    const dc = r2(p.mpc * dy);
    const di = r2(p.mpi * dy);
    const dsp = r2(dy - dc);
    if (![dy, dc, di].every(tenths)) return null;
    const noMpiY = r2(dg / (1 - p.mpc));
    const facts = [
      changeFact("התוצר הלאומי", dy, [[dg, "keynes-induced"], [noMpiY, "keynes-mpi"], [dy * 2, "calc"]]),
      changeFact("הצריכה הפרטית", dc, [[r2(p.mpc * dg), "keynes-induced"], [0, "keynes-induced"], [dy, "calc"]], true),
      changeFact("ההשקעה", di, [[0, "keynes-mpi"], [r2(di + dg), "calc"], [r2(p.mpi * dg), "keynes-induced"]], true),
      ...(r() < 0.4
        ? [
            changeFact("החיסכון האישי", dsp, [[dc, "consume-vs-save"], [dg, "calc"]]),
            changeFact("החיסכון של המשק", di, [[dsp, "in-vs-of"], [r2(dsp + dg), "budget-sign"]]),
          ]
        : []),
    ];
    return question(
      {
        id: "l3-spending",
        lessonId: L3,
        topic: "המכפיל: הוצאות הממשלה",
        prompt: `משק סגור מצוי בשיווי משקל באבטלה, והוא נשאר באבטלה גם אחרי השינוי. הנטייה השולית לצרוך מתוך ההכנסה הפנויה היא ${dec(p.mpc)}${p.mpi ? ` והנטייה השולית להשקיע מתוך התוצר הלאומי היא ${dec(p.mpi)}` : " וההשקעה אינה תלויה בתוצר"}. המסים קבועים. הממשלה מחליטה להגדיל את הצריכה הציבורית ב־${money(dg)}, ולממן את הגידול באמצעות מלווה מהציבור (הנפקת אגרות חוב). איזו מהטענות הבאות נכונה בעקבות התערבות הממשלה?`,
        explanation: `MPE = ${dec(p.mpc)} + ${dec(p.mpi)} = ${dec(r2(p.mpc + p.mpi))}, ולכן k = ${dec(p.k)}. ΔAD = ΔG = ${money(dg)}, ו-ΔY = ${money(dg)} × ${dec(p.k)} = ${money(dy)}. המסים לא השתנו, ולכן ΔC = ${dec(p.mpc)} × ${money(dy)} = ${money(dc)}, ו-ΔI = ${dec(p.mpi)} × ${money(dy)} = ${money(di)}. החיסכון האישי גדל ב-${money(dsp)}, החיסכון הממשלתי קטן ב-${money(dg)}, והחיסכון של המשק גדל ב-${money(di)}, כמו ההשקעה. המימון באג"ח לא משפיע על תרשים השינויים.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function kTaxes(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = propensities(r);
    if (!p) return null;
    const amount = pick(steps(20, 300, 10), r);
    const kind = pick(["cut", "raise", "transfers"] as const, r);
    const dt = kind === "raise" ? amount : -amount;
    const first = r2(-p.mpc * dt);
    const dy = r2(first * p.k);
    const dc = r2(p.mpc * (dy - dt));
    const di = r2(p.mpi * dy);
    if (![first, dy, dc, di].every(tenths)) return null;
    const facts = [
      changeFact("התוצר הלאומי", dy, [[r2(-dt * p.k), "keynes-tax-effect"], [first, "keynes-induced"], [-dy, "keynes-tax-effect"]]),
      changeFact("הצריכה הפרטית", dc, [[first, "keynes-induced"], [r2(p.mpc * dy), "keynes-tax-effect"], [dy, "calc"]], true),
      changeFact("ההשקעה", di, [[0, "keynes-mpi"], [r2(p.mpi * -dt), "keynes-tax-effect"]], true),
    ];
    const action = {
      cut: `הממשלה החליטה לעודד את התעסוקה על ידי הפחתת המסים ב־${money(amount)}, ללא שינוי בצריכה הציבורית.`,
      raise: `הממשלה מגדילה את המסים הקבועים ב־${money(amount)}, ללא שינוי בצריכה הציבורית.`,
      transfers: `הממשלה מגדילה את תשלומי ההעברה ב־${money(amount)}.`,
    }[kind];
    return question(
      {
        id: "l3-taxes",
        lessonId: L3,
        topic: "המכפיל: מסים ותשלומי העברה",
        prompt: `במשק סגור הנמצא באבטלה הנטייה השולית לצרוך מתוך ההכנסה הפנויה היא ${dec(p.mpc)}${p.mpi ? ` והנטייה השולית להשקיע היא ${dec(p.mpi)}` : " וההשקעה אינה תלויה בתוצר"}. ${action} איזו מהטענות הבאות נכונה בעקבות התערבות הממשלה?`,
        explanation: `MPE = ${dec(r2(p.mpc + p.mpi))}, k = ${dec(p.k)}. ${kind === "transfers" ? "תשלומי העברה הם מס שלילי. " : ""}השינוי הראשוני בביקוש: −${dec(p.mpc)} × ${par(dt)} = ${money(first)}. ΔY = ${money(first)} × ${dec(p.k)} = ${money(dy)}. ΔC = ${dec(p.mpc)} × (${money(dy)} − ${par(dt)}) = ${money(dc)}, ו-ΔI = ${dec(p.mpi)} × ${par(dy)} = ${money(di)}.`,
      },
      bookletChoices(r, facts),
    );
  });
}

function kBalanced(rng: Rng): SessionQuestion {
  const mpc = pick([0.5, 0.6, 0.75, 0.8], rng);
  const k = K[String(mpc)];
  const x = pick(steps(20, 200, 10), rng);
  const right = `התוצר הלאומי יגדל ב־${money(x)}, הצריכה הפרטית וההשקעה לא ישתנו.`;
  const wrong: [string, SlipId][] = [
    [`התוצר הלאומי יגדל ב־${money(x)}, הצריכה הפרטית תגדל ב־${money(r2(mpc * x))} ולא יהיה שינוי בהשקעה במשק.`, "keynes-balanced"],
    [`התוצר הלאומי יגדל ב־${money(r2(k * x))}, הצריכה הפרטית תגדל ב־${money(r2(mpc * k * x))} ולא יהיה שינוי בהשקעה במשק.`, "keynes-balanced"],
    [`התוצר הלאומי יגדל ב־${money(r2(k * x))}, הצריכה הפרטית וההשקעה לא ישתנו.`, "keynes-balanced"],
    ["התוצר הלאומי, הצריכה הפרטית וההשקעה לא ישתנו בעקבות התערבות הממשלה.", "keynes-balanced"],
    [`התוצר הלאומי יגדל ב־${money(r2(k * x))}, הצריכה הפרטית תגדל ב־${money(r2(k * x - x))} ולא יהיה שינוי בהשקעה במשק.`, "keynes-balanced"],
  ];
  return question(
    {
      id: "l3-balanced",
      lessonId: L3,
      topic: "תקציב מאוזן",
      prompt: `במשק הנמצא באבטלה הממשלה החליטה להגדיל את הוצאותיה ב־${money(x)} תוך שמירה על תקציב מאוזן (מימון ההוצאות על ידי העלאת המסים). הנטייה השולית לצרוך במשק מתוך ההכנסה הפנויה היא ${dec(mpc)} וההשקעה אינה תלויה בתוצר. איזו מהטענות הבאות נכונה בעקבות התערבות הממשלה?`,
      explanation: `k = ${dec(k)}. ההוצאה מוסיפה לביקוש ${money(x)}, והמס מוריד ${dec(mpc)} × ${money(x)} = ${money(r2(mpc * x))}. השינוי הראשוני: ${money(r2(x - mpc * x))}, ו-ΔY = ${money(r2(x - mpc * x))} × ${dec(k)} = ${money(x)}. ההכנסה הפנויה לא השתנתה (התוצר והמס עלו באותו סכום), ולכן הצריכה לא משתנה.`,
    },
    singleChoices(rng, right, wrong),
  );
}

function kAutonomousC(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = propensities(r);
    if (!p) return null;
    const da = pick(steps(20, 200, 10), r);
    const dy = r2(da * p.k);
    const dc = r2(da + p.mpc * dy);
    if (![dy, dc].every(Number.isInteger)) return null;
    return question(
      {
        id: "l3-autonomous",
        lessonId: L3,
        topic: "המכפיל: שינוי בצריכה",
        prompt: `משק סגור נמצא בשיווי משקל באבטלה. הנטייה השולית לצרוך שווה ${dec(p.mpc)}${p.mpi ? ` והנטייה השולית להשקיע שווה ${dec(p.mpi)}` : " וההשקעה אינה תלויה בתוצר"}. הפרטים החליטו להגדיל את הצריכה הפרטית ב־${money(da)} עבור כל רמה של הכנסה פנויה. מכאן שהצריכה הפרטית תגדל ב:`,
        explanation: `k = ${dec(p.k)}. ΔAD = ${money(da)}, ולכן ΔY = ${money(dy)}. הצריכה גדלה פעמיים: ב-${money(da)} מההחלטה עצמה, ועוד ${dec(p.mpc)} × ${money(dy)} = ${money(r2(p.mpc * dy))} מהגידול בהכנסה. ביחד ${money(dc)}.`,
      },
      numberChoices(r, dc, ([
        [da, "keynes-induced"],
        [dy, "calc"],
        [r2(p.mpc * dy), "keynes-induced"],
        [r2(da + p.mpc * da / (1 - p.mpc)), "keynes-mpi"],
        [r2(dc + da), "calc"],
      ] as W[]).filter(([v]) => tenths(v))),
    );
  });
}

function kPolicy(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const mpc = pick([0.5, 0.6, 0.75, 0.8], r);
    const k = K[String(mpc)];
    const transfers = pick(steps(20, 400, 10), r);
    const gap = r2(mpc * transfers);
    const og = r2(gap * k);
    if (!Number.isInteger(gap) || !Number.isInteger(og)) return null;
    const fromFunctions = r() < 0.5;
    const a = pick(steps(100, 600, 50), r);
    const i0 = pick(steps(50, 300, 50), r);
    const g = pick(steps(50, 300, 50), r);
    const ys = fromFunctions ? r2((a + i0 + g) * k) : pick(steps(2000, 8000, 500), r);
    if (!Number.isInteger(ys)) return null;
    const yf = ys + og;
    const options: Record<string, [string, SlipId | null]> = {
      g: [`להגדיל את הצריכה הציבורית ב־${money(gap)} מבלי לגבות מסים.`, null],
      tr: [`לשלם תשלומי העברה בסך ${money(transfers)} למשפחות הנזקקות.`, null],
      cut: [`להקטין את המסים הקבועים ב־${money(transfers)}.`, null],
      bb: [`להגדיל את הצריכה הציבורית ב־${money(og)} ולגבות מסים ישירים באותו סכום כדי לא להגדיל את הגירעון בתקציב.`, null],
    };
    const key = pick(Object.keys(options), r);
    const right = options[key][0];
    const wrong: [string, SlipId][] = [
      [`להגדיל את הצריכה הציבורית ב־${money(og)} מבלי לגבות מסים.`, "gap-size"],
      [`לשלם תשלומי העברה בסך ${money(gap)} למשפחות הנזקקות.`, "keynes-tax-effect"],
      [`להגדיל את הצריכה הציבורית ב־${money(gap)} ולגבות מסים ישירים באותו סכום כדי לא להגדיל את הגירעון בתקציב.`, "keynes-balanced"],
      [`להקטין את המסים הקבועים ב־${money(og)}.`, "gap-size"],
      [`להקטין את הצריכה הציבורית ב־${money(gap)} מבלי לשנות את המסים.`, "gap-type"],
    ];
    const setup = fromFunctions
      ? `במשק "${pick(ECONOMIES, r)}" פונקציית הצריכה הפרטית היא C = ${money(a)} + ${dec(mpc)}Yd, ההשקעה במשק היא ${money(i0)} והוצאות הממשלה על צריכה ציבורית הן ${money(g)}. הניחו כי במצב המוצא אין הממשלה גובה מסים. רמת התוצר של תעסוקה מלאה היא ${money(yf)}.`
      : `במשק סגור רמת התוצר הלאומי הנקי של שיווי משקל היא ${money(ys)} ואילו רמת התוצר של תעסוקה מלאה היא ${money(yf)}. הנטייה השולית לצרוך של כל המשפחות היא ${dec(mpc)}, והביקוש להשקעה ולצריכה ציבורית אינו תלוי בתוצר.`;
    return question(
      {
        id: "l3-policy",
        lessonId: L3,
        topic: "סגירת פער",
        prompt: `${setup} שער הריבית קבוע. הממשלה מעוניינת לנקוט במדיניות פיסקלית כדי להביא את המשק לשיווי משקל בתעסוקה מלאה וללא עליית מחירים. איזו פעולה על הממשלה לבצע?`,
        explanation: `${fromFunctions ? `Y* = (${money(a)} + ${money(i0)} + ${money(g)}) ÷ ${dec(r2(1 - mpc))} = ${money(ys)}. ` : ""}פער תוצר = ${money(yf)} − ${money(ys)} = ${money(og)}. k = ${dec(k)}, ולכן הפער הדפלציוני ${money(gap)}. דרכים שסוגרות אותו: הגדלת G ב-${money(gap)}; הורדת מסים או תשלומי העברה של ${money(gap)} ÷ ${dec(mpc)} = ${money(transfers)}; או תקציב מאוזן בגודל פער התוצר, ${money(og)}.`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

function kCompare(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const mpc = pick([0.5, 0.6, 0.75, 0.8], r);
    const mpi = pick([0, 0, 0.1, 0.15], r);
    const k = K[String(r2(mpc + mpi))];
    if (!k) return null;
    const x = pick(steps(20, 200, 10), r);
    const og = r2(x * k);
    if (!Number.isInteger(og)) return null;
    const trues: [string, SlipId][] = [["רק דרך I תביא את המשק לשיווי משקל בתעסוקה מלאה.", "keynes-tax-effect"]];
    const falses: [string, SlipId][] = [
      ["שתי הדרכים יביאו לאותו גידול בתוצר של שיווי משקל.", "keynes-tax-effect"],
      ["דרך I תגדיל את התוצר הלאומי במידה רבה יותר, אך דרך II תגדיל את הצריכה הפרטית במידה רבה יותר.", "keynes-tax-effect"],
      ["שתי הדרכים יביאו את המשק לשיווי משקל בתעסוקה מלאה.", "keynes-tax-effect"],
      ["אף אחת מהדרכים לא תביא את המשק לשיווי משקל בתעסוקה מלאה.", "gap-size"],
      ["דרך I עלולה להביא את המשק לפער אינפלציוני.", "gap-size"],
    ];
    (mpi === 0 ? trues : falses).push(["שתי הדרכים יביאו לאותו גידול בצריכה הפרטית.", "keynes-induced"]);
    (mpi > 0 ? trues : falses).push(["דרך I תביא לעלייה גדולה יותר בתוצר הלאומי וגם בצריכה הפרטית ובהשקעה.", "keynes-induced"]);
    const yG = og;
    const yT = r2(mpc * x * k);
    const cG = r2(mpc * yG);
    const cT = r2(mpc * (yT + x));
    return question(
      {
        id: "l3-compare",
        lessonId: L3,
        topic: "הוצאה מול מס",
        prompt: `משק סגור, שבו שער הריבית קבוע, מצוי בשיווי משקל באבטלה והפער הדפלציוני עומד על ${money(x)}. הנטייה השולית לצרוך היא ${dec(mpc)}${mpi ? ` והנטייה השולית להשקיע היא ${dec(mpi)}` : " והביקוש להשקעה אינו תלוי בתוצר"}. הממשלה שוקלת שתי דרכים: I. להגדיל את הצריכה הציבורית ב־${money(x)} מבלי לשנות את המסים. II. להוריד את המסים ב־${money(x)}. בנסיבות המתוארות, איזו מהטענות הבאות היא הנכונה ביותר?`,
        explanation: `k = ${dec(k)}, ופער התוצר ${money(og)}. דרך I: ΔY = ${money(x)} × ${dec(k)} = ${money(yG)}, בדיוק פער התוצר, ו-ΔC = ${money(cG)}. דרך II: השינוי הראשוני ${dec(mpc)} × ${money(x)}, ולכן ΔY = ${money(yT)} בלבד, ו-ΔC = ${dec(mpc)} × (${money(yT)} + ${money(x)}) = ${money(cT)}. ${mpi === 0 ? "בלי השקעה תלויה, הצריכה גדלה באותו סכום בשתי הדרכים." : "כשההשקעה תלויה בתוצר, דרך I מגדילה יותר את התוצר, את הצריכה ואת ההשקעה."}`,
      },
      statementChoices(r, trues, falses),
    );
  });
}

function kFullEmployment(rng: Rng): SessionQuestion {
  const mpc = pick([0.5, 0.6, 0.75, 0.8, 0.9], rng);
  const k = K[String(mpc)];
  const x = pick(steps(10, 100, 10), rng);
  const cut = rng() < 0.6;
  const z = r2(k * mpc * x);
  const verb = cut ? "תגדל" : "תקטן";
  const right = `רמת התוצר הלאומי של שיווי משקל ${verb} ב־${money(z)}.`;
  const wrong: [string, SlipId][] = [
    ["רמת התוצר הלאומי של שיווי משקל לא תשתנה מכיוון שהמשק כבר מצוי בתעסוקה מלאה.", "actual-output"],
    [`רמת התוצר בפועל ${cut ? "תעלה" : "תרד"} ב־${money(x)}.`, "actual-output"],
    [`רמת התוצר הלאומי של שיווי משקל ${cut ? "תקטן" : "תגדל"} ב־${money(z)}.`, "keynes-tax-effect"],
    [`רמת התוצר הלאומי של שיווי משקל ${verb} ב־${money(x)}.`, "keynes-induced"],
    [`רמת התוצר הלאומי של שיווי משקל ${verb} ב־${money(r2(k * x))}.`, "keynes-tax-effect"],
  ];
  return question(
    {
      id: "l3-full-employment",
      lessonId: L3,
      topic: "תעסוקה מלאה ופערים",
      prompt: `הניחו משק סגור המצוי בשיווי משקל בתעסוקה מלאה. הנטייה השולית לצרוך מתוך ההכנסה הפנויה היא ${dec(mpc)}, וכל מרכיבי הביקוש המצרפי האחרים אינם תלויים בגובה התוצר הלאומי. מה צפוי שיקרה אם הממשלה ${cut ? "תקטין" : "תגדיל"} את גובה המסים הקבועים ב־${money(x)} מיליון ₪?`,
      explanation: `k = 1 ÷ (1 − ${dec(mpc)}) = ${dec(k)}. השינוי הראשוני בביקוש: ${cut ? "+" : "−"}${dec(mpc)} × ${money(x)}, ולכן תוצר שיווי המשקל ${verb} ב-${money(z)}. ${cut ? "המשק כבר בתעסוקה מלאה, ולכן התוצר בפועל לא יעלה: נוצר פער אינפלציוני." : "המשק יוצא מתעסוקה מלאה לאבטלה."}`,
    },
    singleChoices(rng, right, wrong),
  );
}

/* ---------- lesson 4: proportional tax, open economy, banking ---------- */

const L4 = "open-banks";
const NICE_K = [2, 2.5, 4, 5, 10];

type Leak = { mpc: number; t: number; mpi: number; mpm: number; mpe: number; k: number };

/** Propensities whose multiplier comes out round: MPE = MPC(1 − t) + MPI − MPM. */
function drawLeak(r: Rng, opts: { tax: boolean; open: boolean }): Leak | null {
  const mpc = pick([0.75, 0.8, 0.9], r);
  const t = opts.tax ? pick([0.1, 0.2, 0.25, 0.5], r) : 0;
  const mpi = pick([0, 0, 0.1, 0.2], r);
  const mpm = opts.open ? pick([0.1, 0.15, 0.2, 0.25], r) : 0;
  const mpe = r2(mpc * (1 - t) + mpi - mpm);
  const k = r2(1 / (1 - mpe));
  if (!NICE_K.includes(k) || mpe <= 0) return null;
  return { mpc, t, mpi, mpm, mpe, k };
}

function leakText(p: Leak) {
  return [
    `הנטייה השולית לצרוך מתוך ההכנסה הפנויה היא ${dec(p.mpc)}`,
    p.t ? `המס במשק הוא מס יחסי בשיעור ${Math.round(p.t * 100)}% מההכנסה הלאומית` : "",
    p.mpi ? `הנטייה השולית להשקיע היא ${dec(p.mpi)}` : "ההשקעה אינה תלויה בתוצר",
    p.mpm ? `הנטייה השולית לייבא היא ${dec(p.mpm)}` : "",
  ].filter(Boolean).join(", ");
}

function mpeText(p: Leak) {
  return `MPE = ${dec(p.mpc)} × (1 − ${dec(p.t)}) + ${dec(p.mpi)} − ${dec(p.mpm)} = ${dec(p.mpe)}, ולכן k = 1 ÷ (1 − ${dec(p.mpe)}) = ${dec(p.k)}.`;
}

const pEquilibrium = (open: boolean) => (rng: Rng): SessionQuestion =>
  attempt(rng, (r) => {
    const p = drawLeak(r, { tax: true, open });
    if (!p) return null;
    const a = pick(steps(100, 600, 50), r);
    const i0 = pick(steps(50, 300, 50), r);
    const g = pick(steps(100, 600, 50), r);
    const ex = open ? pick(steps(100, 400, 50), r) : 0;
    const im0 = open ? pick(steps(0, 200, 50), r) : 0;
    const auto = a + i0 + g + ex - im0;
    const y = r2(auto * p.k);
    const c = r2(a + p.mpc * (1 - p.t) * y);
    const tax = r2(p.t * y);
    const im = r2(im0 + p.mpm * y);
    const sg = r2(tax - g);
    if (![y, c, tax, im].every(Number.isInteger) || auto <= 0 || sg === 0) return null;
    const noTaxY = r2(auto / (1 - p.mpc - p.mpi + p.mpm));
    const facts = [
      fact("התוצר בשיווי משקל במשק", y, [[noTaxY, "prop-tax"], [r2((auto + 2 * im0) * p.k), "calc"], [r2(y + g), "calc"]], stated, true),
      fact("הצריכה הפרטית", c, [[r2(a + p.mpc * y), "prop-tax"], [r2(c + tax), "prop-tax"]], stated, true),
      fact("הכנסות הממשלה ממסים", tax, [[r2(p.t * noTaxY), "prop-tax"], [g, "budget-calc"]], stated, true),
      budget(sg, [[r2(sg + g), "budget-calc"]]),
      ...(open ? [trade(r2(im - ex), [[r2(ex - im0), "calc"]])] : []),
    ];
    const lines = [
      `C = ${money(a)} + ${dec(p.mpc)}Yd`,
      p.mpi ? `I = ${money(i0)} + ${dec(p.mpi)}Y` : `I = ${money(i0)}`,
      `G = ${money(g)}`,
      `T = ${dec(p.t)}Y`,
      ...(open ? [`EX = ${money(ex)}`, im0 ? `IM = ${money(im0)} + ${dec(p.mpm)}Y` : `IM = ${dec(p.mpm)}Y`] : []),
    ];
    return question(
      {
        id: open ? "l4-open-equilibrium" : "l4-prop-equilibrium",
        lessonId: L4,
        topic: open ? "משק פתוח" : "מס יחסי",
        prompt: `לפניך נתונות פונקציות הביקושים במשק ${open ? "פתוח" : "סגור"}: ${lines.join(", ")}. ${ask(r)}`,
        explanation: `שלב 1: C = ${money(a)} + ${dec(p.mpc)}(Y − ${dec(p.t)}Y) = ${money(a)} + ${dec(r2(p.mpc * (1 - p.t)))}Y. שלב 2: AD = ${money(auto)} + ${dec(p.mpe)}Y${open ? " (מוסיפים יצוא ומורידים יבוא)" : ""}. שלב 3: Y* = ${money(auto)} ÷ ${dec(r2(1 - p.mpe))} = ${money(y)}. שלב 4: C = ${money(c)}, T = ${dec(p.t)} × ${money(y)} = ${money(tax)}, ולכן SG = ${money(sg)} (${budgetText(sg)}).${open ? ` IM = ${money(im)}, ולכן ${tradeText(r2(im - ex))}.` : ""}`,
      },
      bookletChoices(r, facts),
    );
  });

function pChange(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const open = r() < 0.5;
    const p = drawLeak(r, { tax: !open || r() < 0.5, open });
    if (!p) return null;
    const balanced = open && !p.t && r() < 0.5;
    const dg = pick(steps(20, 300, 10), r);
    const dtFixed = balanced ? dg : 0;
    const first = r2(dg - p.mpc * dtFixed);
    const dy = r2(first * p.k);
    const dt = r2(dtFixed + p.t * dy);
    const dc = r2(p.mpc * (dy - dt));
    const di = r2(p.mpi * dy);
    const dim = r2(p.mpm * dy);
    const dbd = r2(dg - dt);
    if (![first, dy, dt, dc, di, dim].every(tenths)) return null;
    const closedK = r2(1 / (1 - p.mpc - p.mpi));
    const facts = [
      changeFact("התוצר הלאומי", dy, [[r2(first * closedK), p.t ? "prop-tax" : "open-mpm"], [dg, "keynes-induced"], [r2(dy * 2), "calc"]]),
      changeFact("הצריכה הפרטית", dc, [[r2(p.mpc * dy), p.t ? "prop-tax" : "keynes-tax-effect"], [0, "keynes-balanced"]], true),
      ...(p.mpi ? [changeFact("ההשקעה", di, [[0, "keynes-mpi"], [r2(p.mpi * dg), "keynes-induced"]], true)] : []),
      ...(open ? [changeFact("היבוא", dim, [[0, "open-mpm"], [r2(p.mpm * dg), "keynes-induced"]])] : []),
      ...(p.t ? [changeFact("הגירעון בתקציב", dbd, [[dg, "prop-tax"], [-dbd, "budget-sign"]])] : []),
    ];
    if (facts.length < 3) return null;
    return question(
      {
        id: "l4-change",
        lessonId: L4,
        topic: open ? "משק פתוח: שינויים" : "מס יחסי: שינויים",
        prompt: `במשק ${open ? "פתוח" : "סגור"} המצוי בשיווי משקל באבטלה, ${leakText(p)}. הממשלה מגדילה את הצריכה הציבורית ב־${money(dg)}${balanced ? " תוך שמירה על תקציב מאוזן (העלאת המסים הקבועים באותו סכום)" : ""}. איזו מהטענות הבאות נכונה בעקבות התערבות הממשלה?`,
        explanation: `${mpeText(p)} השינוי הראשוני: ${balanced ? `${money(dg)} − ${dec(p.mpc)} × ${money(dg)} = ${money(first)}` : money(first)}. ΔY = ${money(first)} × ${dec(p.k)} = ${money(dy)}. ${p.t ? `המס היחסי: ΔT = ${dec(p.t)} × ${money(dy)} = ${money(r2(p.t * dy))}. ` : ""}ΔC = ${dec(p.mpc)} × (${money(dy)} − ${money(dt)}) = ${money(dc)}.${p.mpi ? ` ΔI = ${money(di)}.` : ""}${open ? ` ΔIM = ${dec(p.mpm)} × ${money(dy)} = ${money(dim)}.` : ""}${p.t ? ` הגירעון משתנה ב-ΔG − ΔT = ${money(dbd)}.` : ""}`,
      },
      bookletChoices(r, facts),
    );
  });
}

function pMultiplier(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = drawLeak(r, { tax: r() < 0.7, open: r() < 0.6 });
    if (!p || (!p.t && !p.mpm)) return null;
    return question(
      {
        id: "l4-multiplier",
        lessonId: L4,
        topic: "הנטייה השולית להוציא",
        prompt: `במשק ${p.mpm ? "פתוח" : "סגור"} ${leakText(p)}. מהו המכפיל במשק זה?`,
        explanation: `${mpeText(p)} ${p.t ? "המס היחסי מקטין את החלק של כל תוספת שהופך לצריכה. " : ""}${p.mpm ? "היבוא מדליף חלק מהביקוש החוצה. " : ""}שניהם מקטינים את המכפיל.`,
      },
      numberChoices(r, p.k, ([
        [r2(1 / (1 - p.mpc - p.mpi)), p.t ? "prop-tax" : "open-mpm"],
        [r2(1 / (1 - p.mpc * (1 - p.t) - p.mpi - p.mpm)), "open-mpm"],
        [r2(1 / (1 - p.mpc)), "keynes-mpi"],
        [r2(1 / p.mpe), "calc"],
        [r2(p.k * 2), "calc"],
        [r2(p.k + 0.5), "calc"],
        [r2(p.k + 1), "calc"],
        [r2(p.k - 0.5), "calc"],
      ] as W[]).filter(([v]) => Number.isFinite(v) && v > 1 && v < 50 && tenths(v))),
    );
  });
}

/* banking */

const RATIOS = [0.1, 0.2, 0.25, 0.4, 0.5];
const pct = (v: number) => `${Math.round(v * 100)}%`;

function bank(r: Rng) {
  const R = pick(RATIOS, r);
  const m = r2(1 / R);
  const reserves = pick(steps(100, 2000, 100), r);
  const cash = pick(steps(100, 1000, 100), r);
  const deposits = r2(reserves * m);
  const loans = r2(deposits - reserves);
  return { R, m, reserves, cash, base: reserves + cash, deposits, loans, money: r2(deposits + cash) };
}

function bBasic(rng: Rng): SessionQuestion {
  const b = bank(rng);
  const facts = [
    fact("הרזרבות בבנקים המסחריים", b.reserves, [[b.base, "bank-base"], [b.cash, "bank-base"]], stated, true),
    fact("פקדונות העו\"ש", b.deposits, [[r2(b.base * b.m), "bank-base"], [b.loans, "bank-loans"]], stated, true),
    fact("כמות ההלוואות", b.loans, [[b.deposits, "bank-loans"], [r2(b.loans + b.reserves * 2), "calc"]], stated, true),
    fact("כמות הכסף במשק", b.money, [[b.deposits, "bank-money"], [b.base, "bank-money"], [r2(b.deposits + b.reserves), "bank-money"]], stated, true),
  ];
  return question(
    {
      id: "l4-bank-basic",
      lessonId: L4,
      topic: "מאזן הבנק",
      prompt: `יחס הרזרבה בבנקים המסחריים עומד על ${pct(b.R)}, וידוע כי הבנקים תמיד עומדים ביחס הנדרש. בסיס הכסף במשק הוא ${money(b.base)} והמזומן בידי הציבור הוא ${money(b.cash)}. ${ask(rng)}`,
      explanation: `מכפיל הפקדונות = 1 ÷ ${pct(b.R)} = ${dec(b.m)}. רזרבות = בסיס הכסף − מב"צ = ${money(b.base)} − ${money(b.cash)} = ${money(b.reserves)}. עו"ש = ${money(b.reserves)} × ${dec(b.m)} = ${money(b.deposits)}. הלוואות = ${money(b.deposits)} − ${money(b.reserves)} = ${money(b.loans)}. כמות הכסף = עו"ש + מב"צ = ${money(b.money)}.`,
    },
    bookletChoices(rng, facts),
  );
}

function bReserveChange(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const b = bank(r);
    const R2 = pick(RATIOS.filter((x) => x !== b.R), r);
    const m2 = r2(1 / R2);
    const deposits2 = r2(b.reserves * m2);
    const dm = r2(deposits2 - b.deposits);
    if (!Number.isInteger(deposits2)) return null;
    const verb = (v: number) => (v > 0 ? "תגדל" : "תקטן");
    const say = (v: number) => `כמות הכסף ${verb(v)} ב־${money(Math.abs(v))}.`;
    const right = say(dm);
    const wrong: [string, SlipId][] = [
      [say(-dm), "bank-ratio"],
      [say(r2((b.base) * (m2 - b.m))), "bank-base"],
      [`הרזרבות ישתנו ל־${money(r2(b.deposits * R2))}.`, "bank-ratio"],
      [`כמות הכסף לא תשתנה, כי בסיס הכסף לא השתנה.`, "bank-ratio"],
      [say(r2(dm - b.cash)), "bank-money"],
    ];
    return question(
      {
        id: "l4-bank-ratio",
        lessonId: L4,
        topic: "שינוי ביחס הרזרבה",
        prompt: `יחס הרזרבה בבנקים המסחריים עומד על ${pct(b.R)}. בסיס הכסף במשק הוא ${money(b.base)} והמזומן בידי הציבור הוא ${money(b.cash)}. הבנק המרכזי מחליט ${R2 > b.R ? "להגדיל" : "להקטין"} את יחס הרזרבה ל־${pct(R2)}, והציבור לא משנה את המזומן שבידיו. מה יקרה לכמות הכסף?`,
        explanation: `הרזרבות לא משתנות: ${money(b.reserves)}. לפני: מכפיל ${dec(b.m)}, עו"ש ${money(b.deposits)}, כמות הכסף ${money(b.money)}. אחרי: מכפיל ${dec(m2)}, עו"ש ${money(deposits2)}, כמות הכסף ${money(r2(deposits2 + b.cash))}. השינוי: ${money(dm)}.`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

const bInjection = (external: boolean) => (rng: Rng): SessionQuestion =>
  attempt(rng, (r) => {
    const R = pick(RATIOS, r);
    const m = r2(1 / R);
    const x = pick(steps(50, 800, 50), r);
    const positive = r() < 0.6;
    const s = positive ? 1 : -1;
    const dRes = s * x;
    const dDep = r2(dRes * m);
    const dLoans = r2(dDep - dRes);
    const dBase = external ? s * x : 0;
    const dM = external ? dDep : r2(dDep - dRes);
    const action = external
      ? positive
        ? `הבנק המרכזי קנה מהציבור אגרות חוב בסך ${money(x)}`
        : `הבנק המרכזי מכר לציבור אגרות חוב בסך ${money(x)}`
      : positive
        ? `הציבור הפקיד בבנקים מזומן בסך ${money(x)}`
        : `הציבור משך מהבנקים מזומן בסך ${money(x)}`;
    const facts = [
      changeFact("פקדונות העו\"ש", dDep, [[dRes, "bank-ratio"], [-dDep, "bank-direction"]], "plural"),
      changeFact("ההלוואות", dLoans, [[dDep, "bank-loans"], [-dLoans, "bank-direction"]], "plural"),
      changeFact("בסיס הכסף", dBase, external ? [[0, "bank-internal"], [dDep, "bank-base"]] : [[dRes, "bank-internal"], [-dRes, "bank-internal"]]),
      changeFact("כמות הכסף", dM, external ? [[dRes, "bank-ratio"], [r2(dDep - dRes), "bank-internal"]] : [[dDep, "bank-internal"], [0, "bank-internal"]], true),
    ];
    return question(
      {
        id: external ? "l4-external" : "l4-internal",
        lessonId: L4,
        topic: external ? "עירוי חיצוני" : "עירוי פנימי",
        prompt: `יחס הרזרבה בבנקים המסחריים עומד על ${pct(R)}, והבנקים תמיד עומדים ביחס הנדרש. ${action}. ${ask(r)}`,
        explanation: `מכפיל הפקדונות = ${dec(m)}. ${external ? `עירוי חיצוני ${positive ? "חיובי" : "שלילי"}: הכסף ${positive ? "נכנס לרזרבות" : "יוצא מהרזרבות"}, והמב"צ לא משתנה.` : `עירוי פנימי ${positive ? "חיובי" : "שלילי"}: הכסף עובר ${positive ? "מהמב\"צ לרזרבות" : "מהרזרבות למב\"צ"}, ולכן בסיס הכסף לא משתנה.`} Δרזרבות = ${money(dRes)}, Δעו"ש = ${money(dRes)} × ${dec(m)} = ${money(dDep)}, Δהלוואות = ${money(dLoans)}. Δכמות הכסף = Δעו"ש + Δמב"צ = ${money(dDep)} + ${par(external ? 0 : -dRes)} = ${money(dM)}.`,
      },
      bookletChoices(r, facts),
    );
  });

function bOffset(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const R = pick(RATIOS, r);
    const m = r2(1 / R);
    const x = pick(steps(50, 600, 50), r);
    const deposit = r() < 0.5;
    const dM = r2((deposit ? 1 : -1) * x * (m - 1));
    const need = r2(-dM / m);
    if (!tenths(need) || need === 0) return null;
    const say = (v: number) => (v > 0 ? `לקנות מהציבור אגרות חוב בסך ${money(v)}.` : `למכור לציבור אגרות חוב בסך ${money(-v)}.`);
    const right = say(need);
    const wrong: [string, SlipId][] = [
      [say(-need), "bank-direction"],
      [say(-dM), "bank-ratio"],
      [say(r2(-x)), "bank-internal"],
      [say(dM), "bank-direction"],
      [`להגדיל את יחס הרזרבה ל־${pct(Math.min(R * 2, 0.5))}.`, "bank-ratio"],
    ];
    return question(
      {
        id: "l4-offset",
        lessonId: L4,
        topic: "נטרול שינוי",
        prompt: `יחס הרזרבה בבנקים המסחריים עומד על ${pct(R)}. הציבור ${deposit ? "הפקיד בבנקים" : "משך מהבנקים"} מזומן בסך ${money(x)}. מה צריך לעשות הבנק המרכזי, בעירוי חיצוני, כדי שכמות הכסף במשק לא תשתנה?`,
        explanation: `עירוי פנימי ${deposit ? "חיובי" : "שלילי"}: Δרזרבות = ${money(deposit ? x : -x)}, Δעו"ש = ${money(r2((deposit ? x : -x) * m))}, Δמב"צ = ${money(deposit ? -x : x)}, ולכן כמות הכסף ${dM > 0 ? "גדלה" : "קטנה"} ב-${money(Math.abs(dM))}. כדי לנטרל: ${money(Math.abs(dM))} ÷ ${dec(m)} = ${money(Math.abs(need))}, ${need < 0 ? "במכירת אג\"ח (עירוי חיצוני שלילי)" : "בקניית אג\"ח (עירוי חיצוני חיובי)"}.`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

function bConcepts(rng: Rng): SessionQuestion {
  const trues: [string, SlipId][] = [
    ["בעירוי פנימי חיובי, בסיס הכסף אינו משתנה וכמות הכסף גדלה.", "bank-internal"],
    ["בעירוי חיצוני חיובי הבנק המרכזי קונה מהציבור אג\"ח או מט\"ח, והכסף נכנס לרזרבות.", "bank-direction"],
    ["הגדלת יחס הרזרבה מקטינה את מכפיל הפקדונות ואת כמות הכסף, בלי לשנות את הרזרבות.", "bank-ratio"],
    ["בסיס הכסף הוא סכום הרזרבות והמזומן בידי הציבור.", "bank-base"],
  ];
  const falses: [string, SlipId][] = [
    ["בעירוי פנימי חיובי בסיס הכסף גדל.", "bank-internal"],
    ["בעירוי חיצוני חיובי הבנק המרכזי מוכר לציבור אג\"ח, והכסף נכנס לרזרבות.", "bank-direction"],
    ["כמות הכסף היא סכום הרזרבות והמזומן בידי הציבור.", "bank-money"],
    ["הגדלת יחס הרזרבה מגדילה את מכפיל הפקדונות.", "bank-ratio"],
    ["כשהציבור מושך מזומן מהבנקים, כמות הכסף לא משתנה כי הכסף רק עבר לידי הציבור.", "bank-internal"],
    ["מכפיל הפקדונות שווה ליחס הרזרבה.", "bank-ratio"],
    ["בעירוי חיצוני שלילי בסיס הכסף לא משתנה.", "bank-direction"],
  ];
  return question(
    {
      id: "l4-bank-concepts",
      lessonId: L4,
      topic: "המערכת הבנקאית",
      prompt: `איזה מההיגדים הבאים, המתייחסים למערכת הבנקאית, הוא הנכון ביותר?`,
      explanation: `בסיס הכסף = רזרבות + מב"צ, וכמות הכסף = עו"ש + מב"צ. עירוי חיצוני (קנייה או מכירה של אג"ח ומט"ח בידי הבנק המרכזי) משנה את בסיס הכסף. עירוי פנימי (הפקדה או משיכה של הציבור) לא משנה את הבסיס, אבל משנה את כמות הכסף. יחס רזרבה גבוה יותר פירושו מכפיל קטן יותר.`,
    },
    statementChoices(rng, [pick(trues, rng)], falses),
  );
}

/* lesson 4, homework 3 questions 23–35 */

function deficitFact(v: number, wrongs: W[]) {
  return changeFact("הגירעון בתקציב הממשלה", v, wrongs);
}

/** A fixed tax added on top of a proportional tax (questions 26–28). */
function pFixedTax(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = drawLeak(r, { tax: true, open: false });
    if (!p) return null;
    const x = pick(steps(10, 200, 10), r);
    const first = r2(-p.mpc * x);
    const dy = r2(first * p.k);
    const dt = r2(x + p.t * dy);
    const dc = r2(p.mpc * (dy - dt));
    const di = r2(p.mpi * dy);
    if (![first, dy, dt, dc, di].every(tenths)) return null;
    const facts = [
      changeFact("התוצר הלאומי", dy, [[r2(first / (1 - p.mpc - p.mpi)), "prop-tax"], [first, "keynes-induced"], [-x, "keynes-tax-effect"]]),
      changeFact("הצריכה הפרטית", dc, [[first, "keynes-induced"], [r2(p.mpc * dy), "prop-tax"], [dy, "calc"]], true),
      ...(p.mpi ? [changeFact("ההשקעה", di, [[0, "keynes-mpi"], [r2(p.mpi * first), "keynes-induced"]], true)] : []),
      deficitFact(-dt, [[-x, "prop-tax"], [0, "prop-tax"], [dt, "budget-sign"], [r2(-x - p.t * dy), "prop-tax"]]),
    ];
    return question(
      {
        id: "l4-fixed-tax",
        lessonId: L4,
        topic: "מס קבוע על מס יחסי",
        prompt: `משק סגור מצוי בשיווי משקל באבטלה. ${leakText(p)}, ואין מסים קבועים. הממשלה מחליטה להטיל, בנוסף למס היחסי, מס קבוע בסכום של ${money(x)}. איזו מהטענות הבאות נכונה?`,
        explanation: `${mpeText(p)} השינוי הראשוני: −${dec(p.mpc)} × ${money(x)} = ${money(first)}. ΔY = ${money(first)} × ${dec(p.k)} = ${money(dy)}. המסים משתנים פעמיים: +${money(x)} מהמס הקבוע, ו-${dec(p.t)} × ${par(dy)} = ${money(r2(p.t * dy))} מהמס היחסי, ביחד ${money(dt)}. הגירעון משתנה ב-ΔG − ΔT = ${money(-dt)}. ΔC = ${dec(p.mpc)} × (${money(dy)} − ${money(dt)}) = ${money(dc)}.${p.mpi ? ` ΔI = ${dec(p.mpi)} × ${par(dy)} = ${money(di)}.` : ""}`,
      },
      bookletChoices(r, facts),
    );
  });
}

/** Spending financed by an equal fixed tax, with a proportional tax too (questions 29–30). */
function pBalancedProp(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = drawLeak(r, { tax: true, open: false });
    if (!p) return null;
    const x = pick(steps(50, 500, 50), r);
    const first = r2(x - p.mpc * x);
    const dy = r2(first * p.k);
    const dt = r2(x + p.t * dy);
    const sg = r2(dt - x);
    const dc = r2(p.mpc * (dy - dt));
    const di = r2(p.mpi * dy);
    if (![first, dy, dt, dc, di].every(tenths)) return null;
    const facts = [
      changeFact("התוצר של שיווי משקל", dy, [[x, "keynes-balanced"], [r2(x * p.k), "keynes-balanced"], [-dy, "calc"]]),
      words(sg > 0 ? `בתקציב הממשלה ייווצר עודף בסך ${money(sg)}` : "תקציב הממשלה יישאר מאוזן", [["תקציב הממשלה יישאר מאוזן", "prop-tax"], [`בתקציב הממשלה ייווצר גירעון בסך ${money(sg)}`, "budget-sign"]]),
      changeFact("הצריכה הפרטית", dc, [[r2(p.mpc * (dy - x)), "prop-tax"], [0, "keynes-balanced"]], true),
      ...(p.mpi ? [changeFact("ההשקעה הנקייה במשק", di, [[0, "keynes-mpi"], [r2(p.mpi * x), "keynes-induced"]], true)] : []),
    ];
    return question(
      {
        id: "l4-balanced-prop",
        lessonId: L4,
        topic: "תקציב מאוזן עם מס יחסי",
        prompt: `משק סגור מצוי בשיווי משקל באבטלה, ובמצב המוצא תקציב הממשלה מאוזן. ${leakText(p)}. הממשלה מחליטה להגדיל את הצריכה הציבורית ב־${money(x)} ולממן זאת באמצעות הטלת מס קבוע בסכום זהה. מה יקרה במשק כתוצאה מכך?`,
        explanation: `${mpeText(p)} השינוי הראשוני: ${money(x)} − ${dec(p.mpc)} × ${money(x)} = ${money(first)}, ולכן ΔY = ${money(dy)}. המס היחסי מוסיף ${dec(p.t)} × ${money(dy)} = ${money(r2(p.t * dy))} על המס הקבוע, ולכן ΔT = ${money(dt)} מול ΔG = ${money(x)}: ${sg > 0 ? `עודף של ${money(sg)}` : "התקציב נשאר מאוזן"}. ΔC = ${dec(p.mpc)} × (${money(dy)} − ${money(dt)}) = ${money(dc)}.${p.mpi ? ` ΔI = ${dec(p.mpi)} × ${money(dy)} = ${money(di)}.` : ""}`,
      },
      bookletChoices(r, facts),
    );
  });
}

/** How much spending closes the output gap with a proportional tax (questions 25, 30). */
function pGapPolicy(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = drawLeak(r, { tax: true, open: false });
    if (!p) return null;
    const need = pick(steps(50, 1000, 50), r);
    const og = r2(need * p.k);
    const ys = pick(steps(2000, 8000, 500), r);
    if (!Number.isInteger(og)) return null;
    const say = (v: number) => `להגדיל את הוצאותיה ב־${money(v)}.`;
    const closedK = r2(1 / (1 - p.mpc - p.mpi));
    const right = say(need);
    const wrong: [string, SlipId][] = [
      [say(og), "gap-size"],
      [say(r2(og / closedK)), "prop-tax"],
      [say(r2(need * 1.5)), "calc"],
      [say(r2(need / 2)), "calc"],
      [`להגדיל את הוצאותיה ב־${money(need)} ולהטיל מס קבוע בסכום זהה.`, "keynes-balanced"],
    ];
    return question(
      {
        id: "l4-gap-policy",
        lessonId: L4,
        topic: "סגירת פער עם מס יחסי",
        prompt: `רמת התוצר בשיווי משקל במשק סגור היא ${money(ys)}, ורמת התוצר בתעסוקה מלאה היא ${money(ys + og)}. ${leakText(p)}. על מנת להביא את המשק למצב של תעסוקה מלאה, על הממשלה –`,
        explanation: `${mpeText(p)} פער התוצר ${money(og)}. הפער הדפלציוני = ${money(og)} ÷ ${dec(p.k)} = ${money(need)}, וזו התוספת להוצאות שסוגרת אותו. בלי לשים לב למס היחסי היו מקבלים מכפיל ${dec(closedK)} ותשובה אחרת.`,
      },
      singleChoices(r, right, wrong.filter(([t]) => t !== right)),
    );
  });
}

/** Infer MPM from the multiplier, then the change in the import surplus (question 35). */
function pImportFromK(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const mpc = pick([0.8, 0.9], r);
    const k = pick([2, 2.5, 4, 5], r);
    const mpm = r2(mpc - (1 - 1 / k));
    if (mpm <= 0 || !tenths(mpm * 10)) return null;
    const dg = pick(steps(100, 800, 100), r);
    const dy = r2(dg * k);
    const dim = r2(mpm * dy);
    if (!tenths(dim)) return null;
    const right = `יגדל ב־${money(dim)}.`;
    const wrong: [string, SlipId][] = [
      ["חסרים נתונים על מנת לקבוע את השינוי בעודף היבוא.", "open-mpm"],
      ["לא ישתנה.", "open-mpm"],
      [`יקטן ב־${money(dg)}.`, "surplus-sign"],
      [`יגדל ב־${money(r2(dim / 2.5))}.`, "calc"],
      [`יגדל ב־${money(r2((1 - mpc) * dy))}.`, "open-mpm"],
      [`יגדל ב־${money(dg)}.`, "keynes-induced"],
    ];
    return question(
      {
        id: "l4-import-from-k",
        lessonId: L4,
        topic: "משק פתוח: היבוא",
        prompt: `משק פתוח, שבו עודף יבוא, מצוי בשיווי משקל באבטלה. ידוע כי המכפיל הקיינסיאני הוא ${dec(k)}. הצריכה הציבורית, המסים, היצוא והביקוש להשקעה אינם תלויים ברמת התוצר הלאומי, והנטייה השולית לצרוך מתוך ההכנסה הפנויה היא ${dec(mpc)}. הממשלה מגדילה את הצריכה הציבורית ב־${money(dg)}, וכל התוספת מקומית וממומנת באג"ח. מה יקרה לעודף היבוא?`,
        explanation: `k = ${dec(k)}, ולכן MPE = 1 − 1/${dec(k)} = ${dec(r2(1 - 1 / k))}. כאן MPE = MPC − MPM, ולכן MPM = ${dec(mpc)} − ${dec(r2(1 - 1 / k))} = ${dec(mpm)}. ΔY = ${money(dg)} × ${dec(k)} = ${money(dy)}, וΔIM = ${dec(mpm)} × ${money(dy)} = ${money(dim)}. היצוא קבוע, ולכן עודף היבוא גדל ב-${money(dim)}.`,
      },
      singleChoices(r, right, wrong.filter(([t]) => t !== right)),
    );
  });
}

/** Equilibrium with a proportional tax against full employment (question 24). */
function pFullEmployment(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = drawLeak(r, { tax: true, open: false });
    if (!p || p.mpi) return null;
    const a = pick(steps(100, 800, 50), r);
    const i0 = pick(steps(100, 500, 50), r);
    const g = pick(steps(200, 800, 50), r);
    const auto = a + i0 + g;
    const y = r2(auto * p.k);
    const tax = r2(p.t * y);
    const sg = r2(tax - g);
    const gapG = pick(steps(50, 300, 50), r);
    const yf = r2(y + gapG * p.k);
    if (![y, yf].every(Number.isInteger) || !tenths(tax) || sg === 0) return null;
    const right = `המשק יהיה בשיווי משקל באבטלה ברמת תוצר של ${money(y)}, ו${budgetText(sg)}.`;
    const wrong: [string, SlipId][] = [
      [`המשק יהיה בשיווי משקל בתעסוקה מלאה ברמת תוצר של ${money(yf)}, ו${budgetText(r2(p.t * yf - g))}.`, "gap-type"],
      [`המשק יהיה בשיווי משקל באבטלה ברמת תוצר של ${money(y)}, ו${budgetText(-sg)}.`, "budget-sign"],
      ["תוצר שיווי המשקל גבוה מתוצר התעסוקה המלאה, ועל כן קיים במשק פער אינפלציוני.", "gap-type"],
      [`אם הממשלה תגדיל את הצריכה הציבורית ב־${money(r2(yf - y))} ותממן זאת באג"ח, המשק יגיע לשיווי משקל בתעסוקה מלאה.`, "gap-size"],
      [`אם הממשלה תגדיל את הצריכה הציבורית ב־${money(gapG)} ותממן את התוספת במס קבוע באותו סכום, המשק יגיע לשיווי משקל בתעסוקה מלאה.`, "keynes-balanced"],
    ];
    return question(
      {
        id: "l4-prop-full-employment",
        lessonId: L4,
        topic: "מס יחסי ותעסוקה מלאה",
        prompt: `להלן נתונים על משק סגור: C = ${money(a)} + ${dec(p.mpc)}Yd, I = ${money(i0)}, G = ${money(g)}. הממשלה גובה מס בשיעור ${Math.round(p.t * 100)}% מהתוצר הלאומי, ורמת התוצר הלאומי של תעסוקה מלאה היא ${money(yf)}. בהתייחס לנתונים שלעיל, איזה מההיגדים הבאים הוא הנכון ביותר?`,
        explanation: `C = ${money(a)} + ${dec(r2(p.mpc * (1 - p.t)))}Y. AD = ${money(auto)} + ${dec(p.mpe)}Y, ולכן Y* = ${money(auto)} ÷ ${dec(r2(1 - p.mpe))} = ${money(y)}, נמוך מ-Yf: אבטלה. T = ${dec(p.t)} × ${money(y)} = ${money(tax)} מול G = ${money(g)}: ${budgetText(sg)}. לסגירת פער התוצר (${money(r2(yf - y))}) צריך להגדיל את G ב-${money(gapG)} באג"ח.`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

/* exercise 4 and the summary exercise */

const verbM = (v: number) => (v > 0 ? "תגדל" : "תקטן");

type BankEvent = { text: string; dRes: number; dCash: number; external: boolean };

/** An injection: external moves only the reserves, internal moves cash the other way. */
function bankEvent(r: Rng, external: boolean, x: number, positive: boolean): BankEvent {
  const s = positive ? 1 : -1;
  if (external) {
    const kind = pick(["bonds", "forex", "makam"] as const, r);
    const item = kind === "bonds" ? "אגרות חוב" : kind === "forex" ? "מט\"ח" : "מק\"ם";
    const text = positive ? `הבנק המרכזי קנה מהציבור ${item} בסך ${money(x)}` : `הבנק המרכזי מכר לציבור ${item} בסך ${money(x)}`;
    return { text, dRes: s * x, dCash: 0, external };
  }
  const text = positive
    ? pick([`הציבור הפקיד בבנקים מזומן בסך ${money(x)}`, `הציבור החליט להקטין את המזומן שבידיו ב־${money(x)} ולהפקיד אותו`], r)
    : pick([`הציבור החליט למשוך מפקדונות העו"ש סכום של ${money(x)}`, `הציבור החליט להגדיל את המזומן שבידיו ב־${money(x)}`], r);
  return { text, dRes: s * x, dCash: -s * x, external };
}

/** One internal and one external injection together (exercise 4, questions 7–8). */
function bTwoInjections(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const R = pick(RATIOS, r);
    const m = r2(1 / R);
    const x1 = pick(steps(50, 600, 50), r);
    const x2 = r() < 0.3 ? x1 : pick(steps(50, 600, 50), r);
    const inner = bankEvent(r, false, x1, r() < 0.5);
    const outer = bankEvent(r, true, x2, r() < 0.5);
    const dRes = inner.dRes + outer.dRes;
    const dDep = r2(dRes * m);
    const dCash = inner.dCash;
    const dM = r2(dDep + dCash);
    const dBase = dRes + dCash;
    const dLoans = r2(dDep - dRes);
    if (![dDep, dM, dLoans].every(tenths)) return null;
    const facts = [
      changeFact("כמות הכסף", dM, [[dDep, "bank-money"], [-dM, "bank-direction"], [r2(outer.dRes * m), "bank-internal"], [r2(dDep - dCash), "bank-internal"]], true),
      changeFact("בסיס הכסף", dBase, [[dRes, "bank-internal"], [-dBase, "bank-direction"], [r2(dBase * m), "bank-base"]]),
      changeFact("פקדונות העו\"ש", dDep, [[dRes, "bank-ratio"], [r2(outer.dRes * m), "bank-internal"], [r2((outer.dRes - inner.dRes) * m), "bank-direction"]], "plural"),
      changeFact("ההלוואות", dLoans, [[dDep, "bank-loans"], [-dLoans, "bank-direction"]], "plural"),
    ];
    const order = r() < 0.5 ? [outer, inner] : [inner, outer];
    return question(
      {
        id: "l4-two-injections",
        lessonId: L4,
        topic: "עירוי פנימי וחיצוני יחד",
        prompt: `בענף הבנקאות נתון יחס רזרבה של ${pct(R)}, והבנקים תמיד עומדים בדיוק ביחס הנדרש. ${order[0].text}, ובמקביל ${order[1].text}. בעקבות שני השינויים –`,
        explanation: `מכפיל = ${dec(m)}. הפעולה החיצונית: Δרזרבות = ${money(outer.dRes)}, והמזומן לא זז. הפעולה הפנימית: Δרזרבות = ${money(inner.dRes)}, Δמזומן = ${money(dCash)}. סך Δרזרבות = ${money(dRes)}, ולכן Δעו"ש = ${money(dRes)} × ${dec(m)} = ${money(dDep)} וΔהלוואות = ${money(dLoans)}. Δכמות הכסף = ${money(dDep)} + ${par(dCash)} = ${money(dM)}. Δבסיס הכסף = ${money(dRes)} + ${par(dCash)} = ${money(dBase)}.`,
      },
      bookletChoices(r, facts),
    );
  });
}

type Scenario = { text: (v: number) => string; value: number; work: string; wrong: number[] };

/** "Which statement is not true" about injections (exercise 4, questions 9–10). */
function bWhichFalse(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const R = pick(RATIOS, r);
    const m = r2(1 / R);
    const x = pick([100, 200, 500, 1000], r);
    const ext = (s: number) => `עירוי חיצוני ${s > 0 ? "חיובי" : "שלילי"} בסך ${money(x)}`;
    const int = (s: number) => `עירוי פנימי ${s > 0 ? "חיובי" : "שלילי"} בסך ${money(x)}`;
    const sayM = (v: number) => (v === 0 ? "כמות אמצעי התשלום לא תשתנה" : `כמות אמצעי התשלום ${verbM(v)} ב־${money(Math.abs(v))}`);
    const pool: Scenario[] = [];
    for (const s of [1, -1]) {
      const vExt = r2(s * x * m);
      pool.push({ text: (v) => `אם יחול ${ext(s)}, ${sayM(v)}.`, value: vExt, work: `Δרזרבות = ${money(s * x)}, Δעו"ש = ${money(vExt)}, והמזומן לא זז`, wrong: [r2(vExt - s * x), s * x] });
      const vInt = r2(s * x * (m - 1));
      pool.push({ text: (v) => `אם יחול ${int(s)}, ${sayM(v)}.`, value: vInt, work: `Δרזרבות = ${money(s * x)}, Δעו"ש = ${money(r2(s * x * m))}, Δמזומן = ${money(-s * x)}`, wrong: [r2(s * x * m), 0] });
      for (const t of [1, -1]) {
        const v = r2((s + t) * x * m - t * x);
        pool.push({
          text: (w) => `אם יחול ${ext(s)} וגם ${int(t)}, ${sayM(w)}.`,
          value: v,
          work: `Δרזרבות = ${money((s + t) * x)}, Δעו"ש = ${money(r2((s + t) * x * m))}, Δמזומן = ${money(-t * x)}`,
          wrong: [r2((s + t) * x * m), r2(v + 2 * t * x)],
        });
      }
    }
    const picked = shuffleWith(pool, r).slice(0, 5);
    const bad = picked[Math.floor(r() * 5)];
    const wrongValue = pick(bad.wrong.filter((w) => w !== bad.value && tenths(w)), r);
    if (wrongValue === undefined) return null;
    const right = bad.text(wrongValue);
    const trues: [string, SlipId][] = picked.filter((s) => s !== bad).map((s) => [s.text(s.value), "bank-false-pick"]);
    return question(
      {
        id: "l4-which-false",
        lessonId: L4,
        topic: "איזה משפט אינו נכון",
        prompt: `מערכת הבנקים שומרת תמיד על יחס רזרבה של ${pct(R)} כנגד פקדונות העו"ש, שהם הפקדונות היחידים במערכת. הציבור מחזיק בידיו מזומן וגם פקדונות עו"ש. איזה מהמשפטים הבאים אינו נכון?`,
        explanation: `מכפיל = 1 ÷ ${pct(R)} = ${dec(m)}. בעירוי חיצוני המזומן לא זז; בעירוי פנימי המזומן זז הפוך לרזרבות. במשפט שאינו נכון: ${bad.work}, ולכן ${sayM(bad.value)} ולא ${wrongValue === 0 ? "תישאר ללא שינוי" : `ב־${money(Math.abs(wrongValue))}`}. שאר המשפטים נכונים.`,
      },
      singleChoices(r, right, trues),
    );
  });
}

/** Neutralise external (and sometimes internal) changes with bonds (summary 6, exercise 4 question 14). */
function bOffsetMixed(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const R = pick(RATIOS, r);
    const m = r2(1 / R);
    const e = pick(steps(20, 300, 10), r) * (r() < 0.5 ? 1 : -1);
    const withCash = r() < 0.6;
    const c = withCash ? pick(steps(10, 100, 10), r) * (r() < 0.5 ? 1 : -1) : 0;
    const kind = pick(["forex", "loan"] as const, r);
    if (kind === "loan" && e < 0) return null;
    const first =
      kind === "loan"
        ? `הממשלה לוותה מהבנק המרכזי ${money(e)} מיליון ₪ כדי לפדות אג"ח ממשלתיות שהיו בידי הציבור והגיע מועד פירעונן`
        : e > 0
          ? `הבנק המרכזי קנה מט"ח בשוק החופשי בסכום של ${money(e)} מיליון ₪`
          : `הבנק המרכזי מכר מט"ח בשוק החופשי בסכום של ${money(-e)} מיליון ₪`;
    const second = c === 0 ? "" : ` במקביל הציבור ${c > 0 ? "מגדיל" : "מקטין"} את כמות המזומן שבידיו ב־${money(Math.abs(c))} מיליון ₪.`;
    const dRes = e - c;
    const dDep = r2(dRes * m);
    const dM = r2(dDep + c);
    const need = r2(-dM / m);
    if (!tenths(need) || need === 0) return null;
    const say = (v: number) => (v > 0 ? `לקנות מהציבור אג"ח בסך ${money(v)} מיליון ₪.` : `למכור לציבור אג"ח בסך ${money(-v)} מיליון ₪.`);
    const right = say(need);
    const wrong: [string, SlipId][] = [
      [say(-need), "bank-direction"],
      [say(-e), "bank-internal"],
      [say(r2(-dM)), "bank-offset"],
      [say(r2(-e / m)), "bank-offset"],
      [say(r2(-e * m)), "bank-offset"],
      [say(r2(-dRes)), "bank-internal"],
      ["לא לעשות דבר.", "bank-direction"],
    ];
    return question(
      {
        id: "l4-offset-mixed",
        lessonId: L4,
        topic: "נטרול עירוי חיצוני",
        prompt: `יחס הרזרבה הנדרש על פקדונות עו"ש הוא ${pct(R)}, ומערכת הבנקים שומרת עליו תמיד. ${first}.${second} הבנק המרכזי רוצה שבסך הכול לא יחול שינוי בכמות הכסף. מה עליו לעשות?`,
        explanation: `${kind === "loan" ? "פדיון האג\"ח בכסף מהבנק המרכזי הוא עירוי חיצוני חיובי" : e > 0 ? "קניית מט\"ח היא עירוי חיצוני חיובי (כמו קניית אג\"ח)" : "מכירת מט\"ח היא עירוי חיצוני שלילי (כמו מכירת אג\"ח)"}: רזרבות ${money(e)}.${c === 0 ? "" : ` ${c > 0 ? "הגדלת" : "הקטנת"} המזומן היא עירוי פנימי ${c > 0 ? "שלילי" : "חיובי"}: רזרבות ${money(-c)}, מזומן ${money(c)}.`} סך Δרזרבות = ${money(dRes)}, Δעו"ש = ${money(dDep)}, Δכמות הכסף = ${money(dM)}. הנטרול הוא עירוי חיצוני, שבו המזומן לא זז: ${money(Math.abs(dM))} ÷ ${dec(m)} = ${money(Math.abs(need))}, כלומר ${need > 0 ? "לקנות" : "למכור"} אג"ח.${c === 0 ? " כששתי הפעולות חיצוניות, הנטרול שווה לשינוי עצמו ולא צריך את המכפיל." : ""}`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

const pctFine = (v: number) => `${String(Number((v * 100).toFixed(2)))}%`;

/** A cash change, offset by a new reserve ratio (summary exercise, question 5). */
function bRatioToHold(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const R = pick([0.2, 0.25], r);
    const reserves = pick(steps(400, 1200, 100), r);
    const deposits = r2(reserves / R);
    const loans = deposits - reserves;
    const cash = pick(steps(300, 1000, 100), r);
    const up = r() < 0.7;
    const dc = (up ? 1 : -1) * pick(steps(100, 300, 50), r);
    const M = deposits + cash;
    const res2 = reserves - dc;
    const cash2 = cash + dc;
    const dep2 = M - cash2;
    if (res2 <= 0 || dep2 <= res2) return null;
    const R2 = res2 / dep2;
    const right = pctFine(R2);
    const options = new Map<string, SlipId>([
      [pctFine(res2 / deposits), "bank-ratio"],
      [pctFine(reserves / dep2), "bank-internal"],
      [pctFine(res2 / M), "bank-money"],
      [pctFine(R), "bank-ratio"],
      [pctFine(dep2 ? reserves / (deposits - dc) : 0), "bank-internal"],
      [pctFine(R2 + 0.03), "calc"],
    ]);
    options.delete(right);
    return question(
      {
        id: "l4-ratio-hold",
        lessonId: L4,
        topic: "יחס רזרבה חדש לנטרול",
        prompt: `המאזן המאוחד של מערכת הבנקים המסחריים: רזרבות ${money(reserves)}, הלוואות ${money(loans)}, פקדונות עו"ש ${money(deposits)}. הבנקים שומרים תמיד על יחס הרזרבה הנדרש. הציבור מחזיק מזומן בסך ${money(cash)}, ועכשיו מחליט ${up ? "להגדיל" : "להקטין"} את כמות המזומן שבידיו ב־${money(Math.abs(dc))} (עירוי פנימי ${up ? "שלילי" : "חיובי"}). הבנק המרכזי רוצה למנוע כל שינוי בכמות אמצעי התשלום, ולשם כך משנה את יחס הרזרבה החוקי. מהו (בקירוב) יחס הרזרבה החדש?`,
        explanation: `כמות הכסף לפני = ${money(deposits)} + ${money(cash)} = ${money(M)}. אחרי: המזומן = ${money(cash2)} והרזרבות = ${money(res2)}. כדי שכמות הכסף תישאר ${money(M)}, העו"ש צריך להיות ${money(M)} − ${money(cash2)} = ${money(dep2)}. היחס החדש = ${money(res2)} ÷ ${money(dep2)} ≈ ${right}.`,
      },
      singleChoices(r, right, [...options.entries()]),
    );
  });
}

/** A new reserve ratio and a cash change together (exercise 4, questions 13 and 15). */
function bRatioAndCash(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const R1 = pick(RATIOS, r);
    const R2 = pick(RATIOS.filter((x) => x !== R1), r);
    const reserves = pick(steps(300, 1500, 100), r);
    const cash = pick(steps(100, 800, 100), r);
    const dc = pick(steps(50, 200, 50), r) * (r() < 0.7 ? 1 : -1);
    const dep1 = r2(reserves / R1);
    const res2 = reserves - dc;
    const dep2 = r2(res2 / R2);
    if (res2 <= 0 || ![dep1, dep2].every(Number.isInteger)) return null;
    const dDep = dep2 - dep1;
    const dM = dDep + dc;
    const dLoans = r2(dep2 - res2 - (dep1 - reserves));
    const ratioOnly = r2(reserves / R2 - dep1);
    const facts = [
      changeFact("כמות הכסף", dM, [[dDep, "bank-money"], [ratioOnly, "bank-internal"], [-dM, "bank-direction"], [r2(dM + 2 * dc), "bank-internal"]], true),
      changeFact("בסיס הכסף", 0, [[-dc, "bank-internal"], [dc, "bank-internal"]]),
      changeFact("פקדונות העו\"ש", dDep, [[ratioOnly, "bank-internal"], [0, "bank-ratio"], [-dDep, "bank-direction"]], "plural"),
      changeFact("ההלוואות", dLoans, [[dDep, "bank-loans"], [-dLoans, "bank-direction"]], "plural"),
    ];
    const showBalance = r() < 0.5;
    return question(
      {
        id: "l4-ratio-cash",
        lessonId: L4,
        topic: "שינוי יחס רזרבה ומזומן יחד",
        prompt: showBalance
          ? `להלן נתונים מתוך המאזן המאוחד של מערכת הבנקים המסחריים: רזרבות ${money(reserves)}, הלוואות לציבור ${money(dep1 - reserves)}, פקדונות עו"ש ${money(dep1)}. הבנקים שומרים תמיד על יחס הרזרבה הנדרש. הציבור מחזיק בידיו מזומן בסך ${money(cash)}. עתה מחליט הציבור ${dc > 0 ? "להגדיל" : "להקטין"} את כמות המזומן שבידיו ב־${money(Math.abs(dc))}, ובמקביל הבנק המרכזי ${R2 > R1 ? "מעלה" : "מוריד"} את יחס הרזרבה הנדרש ל־${pct(R2)}. ${ask(r)}`
          : `במשק, מערכת בנקים המחזיקה פקדונות עו"ש בלבד, ויחס הרזרבה הוא ${pct(R1)}. רזרבות הבנקים מסתכמות ב־${money(reserves)}, והציבור מחזיק ${money(cash)} במזומן. עתה החליט הבנק המרכזי ${R2 > R1 ? "להעלות" : "להוריד"} את יחס הרזרבה ל־${pct(R2)}, ובמקביל החליט הציבור ${dc > 0 ? "להגדיל" : "להקטין"} את המזומן שבידיו ב־${money(Math.abs(dc))}. הבנקים מתאימים את עצמם מיד. ${ask(r)}`,
        explanation: `${showBalance ? `יחס הרזרבה לפני = ${money(reserves)} ÷ ${money(dep1)} = ${pct(R1)}. ` : ""}לפני: עו"ש ${money(dep1)}, הלוואות ${money(dep1 - reserves)}, כמות הכסף ${money(dep1 + cash)}, בסיס הכסף ${money(reserves + cash)}. אחרי: מזומן ${money(cash + dc)}, רזרבות ${money(res2)}, עו"ש = ${money(res2)} ÷ ${pct(R2)} = ${money(dep2)}, הלוואות ${money(dep2 - res2)}. כמות הכסף ${money(dep2 + cash + dc)}, כלומר ${money(dM)}. Δעו"ש = ${money(dDep)}, Δהלוואות = ${money(dLoans)}. בסיס הכסף ${money(reserves + cash)}, ללא שינוי: הכסף רק עבר בין הרזרבות למזומן.`,
      },
      bookletChoices(r, facts),
    );
  });
}

/** Close a gap with a proportional tax, and read the budget (summary exercise, question 4). */
function pGapBudget(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const p = drawLeak(r, { tax: true, open: false });
    if (!p) return null;
    const need = pick(steps(50, 500, 50), r);
    const og = r2(need * p.k);
    const dt = r2(p.t * og);
    const sg = r2(dt - need);
    const half = r2(need / 2);
    const halfY = r2(half * p.k);
    const halfSg = r2(p.t * halfY - half);
    const saving = r2(p.mpi * og);
    if (![og, dt, halfY, halfSg, saving].every(tenths) || saving === r2(need * 2)) return null;
    const unit = pick(["זוז", "מיליון ₪"], r);
    const right = `אם הממשלה תגדיל את הצריכה הציבורית ב־${money(need)}, מבלי להעלות את שיעור המס, המשק יגיע לשיווי משקל בתעסוקה מלאה ו${budgetText(sg)}.`;
    const wrong: [string, SlipId][] = [
      [`אם הממשלה תגדיל את הצריכה הציבורית ב־${money(need)}, מבלי להעלות את שיעור המס, המשק יגיע לשיווי משקל בתעסוקה מלאה ו${budgetText(-need)}.`, "prop-tax"],
      [`כדי להביא את המשק לתעסוקה מלאה, על הממשלה להגדיל את הצריכה הציבורית ב־${money(og)}, מבלי להעלות את שיעור המס.`, "gap-size"],
      [`אם הממשלה תגדיל את הצריכה הציבורית ב־${money(half)}, מבלי להעלות את שיעור המס, התוצר הלאומי יגדל ב־${money(halfY)} ו${budgetText(-half)}.`, "prop-tax"],
      [`אם הממשלה תגדיל את הצריכה הציבורית ב־${money(need)}, מבלי להעלות את שיעור המס, המשק יגיע לשיווי משקל בתעסוקה מלאה והחיסכון של המשק יגדל ב־${money(r2(need * 2))}.`, "in-vs-of"],
      [`אם הממשלה תגדיל את הצריכה הציבורית ב־${money(need)}, מבלי להעלות את שיעור המס, המשק יגיע לפער אינפלציוני ותתרחש עליית מחירים.`, "gap-size"],
    ];
    return question(
      {
        id: "l4-gap-budget",
        lessonId: L4,
        topic: "סגירת פער והתקציב",
        prompt: `במשק סגור ${leakText(p)}. הצריכה הציבורית קבועה. המשק בשיווי משקל באבטלה, עם פער תוצר של ${money(og)} ${unit}. במצב המוצא תקציב הממשלה מאוזן. איזה מההיגדים הוא הנכון ביותר?`,
        explanation: `${mpeText(p)} כדי לסגור פער תוצר של ${money(og)} צריך ΔG = ${money(og)} ÷ ${dec(p.k)} = ${money(need)}. המסים עולים ב־${dec(p.t)} × ${money(og)} = ${money(dt)}, ולכן התקציב: ${money(dt)} − ${money(need)} = ${money(sg)}: ${budgetText(sg)}. החיסכון של המשק שווה להשקעה: ΔI = ${dec(p.mpi)} × ${money(og)} = ${money(saving)}. עם ΔG = ${money(half)} התוצר גדל ב־${money(halfY)}, ו${budgetText(halfSg)}.`,
      },
      singleChoices(r, right, wrong.filter(([t]) => t !== right)),
    );
  });
}

/** Starting balance and a ratio change, "which is not true" (banks, example 1 in class). */
function bLevelsWhichFalse(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const b = bank(r);
    const R2 = pick(RATIOS.filter((x) => x !== b.R), r);
    const m2 = r2(1 / R2);
    const dep2 = r2(b.reserves * m2);
    const dM = r2(dep2 - b.deposits);
    const trapValue = r2(b.deposits * R2);
    if (!Number.isInteger(dep2) || !Number.isInteger(trapValue) || trapValue === b.reserves) return null;
    const move = R2 > b.R ? (R2 === r2(b.R * 2) ? "יגדיל את יחס הרזרבה פי שניים" : `יעלה את יחס הרזרבה ל־${pct(R2)}`) : `יוריד את יחס הרזרבה ל־${pct(R2)}`;
    type Line = { say: (v: number) => string; value: number; wrong: number; work: string };
    const lines: Line[] = [
      { say: (v) => `כמות הכסף היא ${money(v)}.`, value: b.money, wrong: b.deposits, work: `כמות הכסף = עו"ש + מב"צ = ${money(b.deposits)} + ${money(b.cash)} = ${money(b.money)}` },
      { say: (v) => `הרזרבות בבנקים המסחריים הן ${money(v)}.`, value: b.reserves, wrong: b.base, work: `רזרבות = בסיס הכסף − מב"צ = ${money(b.base)} − ${money(b.cash)} = ${money(b.reserves)}` },
      { say: (v) => `כמות ההלוואות היא ${money(v)}.`, value: b.loans, wrong: b.deposits, work: `הלוואות = עו"ש − רזרבות = ${money(b.deposits)} − ${money(b.reserves)} = ${money(b.loans)}` },
      { say: (v) => `פקדונות העו"ש הם ${money(v)}.`, value: b.deposits, wrong: r2(b.base * b.m), work: `עו"ש = ${money(b.reserves)} × ${dec(b.m)} = ${money(b.deposits)}` },
      {
        say: (v) => `אם הבנק המרכזי ${move}, כמות הכסף ${verbM(v)} ב־${money(Math.abs(v))}.`,
        value: dM,
        wrong: r2(b.base * (m2 - b.m)),
        work: `ביחס של ${pct(R2)} המכפיל הוא ${dec(m2)}. הרזרבות נשארות ${money(b.reserves)}, העו"ש החדש = ${money(b.reserves)} × ${dec(m2)} = ${money(dep2)}, ולכן כמות הכסף משתנה ב־${money(dM)}`,
      },
    ];
    const trap = r() < 0.55;
    const badIndex = Math.floor(r() * lines.length);
    const bad = lines[badIndex];
    if (!trap && (bad.wrong === bad.value || Math.sign(bad.wrong) !== Math.sign(bad.value))) return null;
    const right = trap
      ? `אם הבנק המרכזי ${move}, הרזרבות ישתנו ל־${money(trapValue)}.`
      : bad.say(bad.wrong);
    const trues = (trap ? shuffleWith(lines, r).slice(0, 4) : lines.filter((l) => l !== bad)).map((l): [string, SlipId] => [l.say(l.value), "bank-false-pick"]);
    return question(
      {
        id: "l4-bank-which-false",
        lessonId: L4,
        topic: "מצב מוצא: מה לא נכון",
        prompt: `יחס הרזרבה בענף הבנקאות הוא ${pct(b.R)}, והבנקים תמיד עומדים ביחס הנדרש. בסיס הכסף ${money(b.base)}, והמזומן בידי הציבור ${money(b.cash)}. איזו מהטענות הבאות אינה נכונה?`,
        explanation: `מכפיל = ${dec(b.m)}. ${lines.map((l) => l.work).join(". ")}. ${trap ? `שינוי ביחס הרזרבה לא משנה את הרזרבות: הן נשארות ${money(b.reserves)} ולא ${money(trapValue)}. משתנים רק העו"ש וההלוואות.` : `לכן הטענה "${bad.say(bad.wrong)}" אינה נכונה: הערך הנכון הוא ${money(bad.value)}.`}`,
      },
      singleChoices(r, right, trues),
    );
  });
}

/* ---------- lesson 5: the combined model (Keynes + money market) ---------- */

const L5 = "combined-model";

type Dir = 1 | 0 | -1;
type CmVar = "Y" | "r" | "C" | "I" | "m" | "P";
type Outcome = Record<CmVar, Dir>;
type CmState = "unemployment" | "full";
type CmPolicy = "g-bonds" | "g-taxes" | "t-cut" | "money-up" | "g-cut" | "t-up" | "money-down";

const CM_WORDS: Record<CmVar, { name: string; up: string; down: string; same: string; slip: SlipId }> = {
  Y: { name: "התוצר הלאומי", up: "יעלה", down: "ירד", same: "לא ישתנה", slip: "cm-state" },
  r: { name: "שער הריבית", up: "יעלה", down: "ירד", same: "לא ישתנה", slip: "cm-crowding" },
  C: { name: "הצריכה הפרטית", up: "תגדל", down: "תקטן", same: "לא תשתנה", slip: "cm-c-rate" },
  I: { name: "ההשקעה", up: "תגדל", down: "תקטן", same: "לא תשתנה", slip: "cm-i-rate" },
  m: { name: "כמות הכסף", up: "תגדל", down: "תקטן", same: "לא תשתנה", slip: "cm-money" },
  P: { name: "רמת המחירים", up: "תעלה", down: "תרד", same: "לא תשתנה", slip: "cm-prices" },
};

function cmSay(v: CmVar, d: Dir) {
  const w = CM_WORDS[v];
  return `${w.name} ${d > 0 ? w.up : d < 0 ? w.down : w.same}`;
}

const CM_EXPANSIVE: CmPolicy[] = ["g-bonds", "g-taxes", "t-cut", "money-up"];

/** The results table from class: default C(Yd) and I(r), money demand depends on output and rate. */
function cmOutcome(policy: CmPolicy, state: CmState): Outcome {
  const o = (Y: Dir, r: Dir, C: Dir, I: Dir, m: Dir, P: Dir): Outcome => ({ Y, r, C, I, m, P });
  if (state === "full" && CM_EXPANSIVE.includes(policy)) {
    if (policy === "g-bonds") return o(0, 1, 0, -1, 0, 1);
    if (policy === "g-taxes") return o(0, 1, -1, -1, 0, 1);
    if (policy === "t-cut") return o(0, 1, 1, -1, 0, 1);
    return o(0, 0, 0, 0, 1, 1);
  }
  switch (policy) {
    case "g-bonds":
    case "t-cut":
      return o(1, 1, 1, -1, 0, 0);
    case "g-taxes":
      return o(1, 1, -1, -1, 0, 0);
    case "money-up":
      return o(1, -1, 1, 1, 1, 0);
    case "g-cut":
    case "t-up":
      return o(-1, -1, -1, 1, 0, 0);
    default:
      return o(-1, 1, -1, -1, -1, 0);
  }
}

function cmPolicyText(policy: CmPolicy, r: Rng, pct?: number) {
  const options: Record<CmPolicy, string[]> = {
    "g-bonds": [
      "הממשלה מגדילה את הצריכה הציבורית ומממנת את התוספת באמצעות מלווה מהציבור",
      "הממשלה מגדילה את הוצאותיה ומממנת את הגידול במכירת אגרות חוב לציבור",
      "בשל אילוצים קואליציוניים נדרשה הממשלה להגדיל את הוצאותיה, והיא מממנת זאת במלווה מהציבור",
      "הממשלה מגדילה את ההשקעה הממשלתית בתשתיות ומממנת אותה בהנפקת אג\"ח",
    ],
    "g-taxes": ["הממשלה מגדילה את הצריכה הציבורית ומממנת את התוספת בהטלת מס קבוע על משקי הבית בסכום זהה"],
    "t-cut": [
      "הממשלה מגדילה את תשלומי ההעברה לציבור ומממנת זאת במלווה מהציבור",
      "הממשלה מורידה את המסים הישירים ומממנת את הגירעון במכירת אגרות חוב לציבור",
    ],
    "money-up": [
      "הבנק המרכזי קונה אגרות חוב מהציבור",
      "הבנק המרכזי מוריד את יחס הרזרבה הנדרש מהבנקים המסחריים",
      "הבנק המרכזי קונה דולרים בסכום משמעותי",
      "הבנק המרכזי מוריד את שער הריבית המוניטרית",
      "הבנק המרכזי מבצע עירוי חיצוני חיובי",
    ],
    "g-cut": ["הממשלה מקטינה את הצריכה הציבורית", "הממשלה מצמצמת את הוצאותיה"],
    "t-up": ["הממשלה מעלה את המסים הישירים", "הממשלה מקטינה את תשלומי ההעברה לציבור"],
    "money-down": [
      "הבנק המרכזי מוכר אגרות חוב לציבור",
      "הבנק המרכזי מעלה את יחס הרזרבה הנדרש",
      "הבנק המרכזי מעלה את שער הריבית המוניטרית",
      "הבנק המרכזי מוכר מט\"ח בסכום משמעותי",
    ],
  };
  if (pct && policy === "money-up") return `הבנק המרכזי מגדיל את כמות הכסף ב־${pct}%`;
  return pick(options[policy], r);
}

const CM_DEPS = [
  "הצריכה הפרטית תלויה בהכנסה הפנויה בלבד, וההשקעה תלויה בשער הריבית בלבד",
  "הצריכה הפרטית אינה מושפעת משינויים בשער הריבית, וההשקעה אינה תלויה בתוצר",
  "ההשקעה אינה מושפעת משינויים בתוצר הלאומי, והצריכה הפרטית אינה מושפעת משינויים בשער הריבית",
];

const stateText = (s: CmState) => (s === "full" ? "שיווי משקל בתעסוקה מלאה" : "שיווי משקל באבטלה");

function cmKind(policy: CmPolicy) {
  const monetary = policy === "money-up" || policy === "money-down";
  const expansive = CM_EXPANSIVE.includes(policy);
  return `מדיניות ${monetary ? "מוניטרית" : "פיסקלית"} ${expansive ? "מרחיבה" : "מצמצמת"}`;
}

/** The process in words, as dictated in class. */
function cmProcess(policy: CmPolicy, state: CmState) {
  const full = state === "full";
  switch (policy) {
    case "g-bonds":
      return full
        ? "G↑ → AD↑, אבל המשק כבר בתעסוקה מלאה, ולכן נוצר פער אינפלציוני שחייב להיסגר: P↑ → m/P↓ → r↑ → I↓. ההשקעה יורדת בדיוק בגובה הגידול ב-G, והתוצר חוזר לתעסוקה מלאה. C לא משתנה, כי התוצר והמסים לא השתנו. הממשלה לא משנה את כמות הכסף."
        : "G↑ → AD↑ → Y*↑ → Ld↑ → r↑ → I↓. ההשפעה החוזרת חלשה מההשפעה הראשונית ורק מקזזת, ולכן התוצר עולה, אבל פחות מלפי המכפיל. C עולה עם התוצר. מימון במלווה מהציבור לא משנה את כמות הכסף, ובאבטלה המחירים לא עולים.";
    case "t-cut":
      return full
        ? "הפחתת מסים או הגדלת תשלומי העברה מגדילה את ההכנסה הפנויה, ולכן C↑ ו-AD↑. בתעסוקה מלאה נוצר פער אינפלציוני: P↑ → m/P↓ → r↑ → I↓, וההשקעה יורדת בדיוק בגובה העלייה ב-C. התוצר לא משתנה."
        : "T↓ (תשלומי העברה הם מס שלילי) → C↑ → AD↑ → Y*↑ → Ld↑ → r↑ → I↓. התוצר עולה, אבל פחות מלפי המכפיל. כמות הכסף והמחירים לא משתנים.";
    case "g-taxes":
      return full
        ? "G↑ ו-T↑ בסכום זהה: C יורדת רק בחלק יחסי (MPC), ולכן AD עדיין עולה ונוצר פער אינפלציוני: P↑ → m/P↓ → r↑ → I↓. התוצר לא משתנה, ההכנסה הפנויה ירדה בגלל המס ולכן C קטנה, וגם I קטנה."
        : "G↑ ו-T↑ בסכום זהה: C↓ בחלק יחסי, ו-AD עולה מעט. Y*↑ → Ld↑ → r↑ → I↓, ולכן התוצר עולה בפחות מהתוספת להוצאות. ההכנסה הפנויה (Y − T) יורדת, ולכן C קטנה. זו מדיניות מרחיבה, אבל חלשה יותר ממימון באג\"ח.";
    case "money-up":
      return full
        ? "m↑ → m/P↑ → r↓ → I↑ → AD↑. בתעסוקה מלאה נוצר פער אינפלציוני: P↑ באותו שיעור כמו m, ולכן m/P חוזר למקומו, הריבית וההשקעה חוזרות למצב המוצא. רק המחירים עולים (ניטרליות הכסף)."
        : "m↑ → m/P↑ (ההיצע זז ימינה) → r↓ → I↑ → AD↑ → Y*↑, ו-C עולה עם התוצר. באבטלה המחירים לא משתנים, ובזה נגמר התהליך.";
    case "g-cut":
    case "t-up":
      return "מדיניות פיסקלית מצמצמת היא ההפך מעמודת האבטלה, בכל מצב מוצא: AD↓ → Y*↓ → Ld↓ → r↓ → I↑ (מקזז רק חלק). C קטנה עם התוצר. כמות הכסף לא משתנה, ובמודל המחירים לא יורדים.";
    default:
      return "מדיניות מוניטרית מצמצמת היא ההפך מעמודת האבטלה, בכל מצב מוצא: m↓ → m/P↓ → r↑ → I↓ → AD↓ → Y*↓, ו-C קטנה עם התוצר. במודל המחירים לא יורדים.";
  }
}

/** Keeps arrow chains such as "Y↑ → r↑" left to right inside Hebrew text. */
const CM_CHAIN = /[A-Za-z*/%Δ]+[↑↓](?:\s*→\s*[A-Za-z*/%Δ]+[↑↓])*/g;
const cmIsolate = (text: string) => text.replace(CM_CHAIN, (chain) => `\u2066${chain}\u2069`);

function cmQuestion(base: { id: string; topic: string; prompt: string; explanation: string }, built: Built): SessionQuestion {
  return { ...base, explanation: cmIsolate(base.explanation), lessonId: L5, ...built, calc: false, fixedOrder: true };
}

function cmFacts(out: Outcome, vars: CmVar[], extra: Fact[] = []): Fact[] {
  return [
    ...vars.map((v) =>
      words(cmSay(v, out[v]), ([1, 0, -1] as Dir[]).filter((d) => d !== out[v]).map((d): [string, SlipId] => [cmSay(v, d), CM_WORDS[v].slip])),
    ),
    ...extra,
  ];
}

const cmAsk = (r: Rng) => pick(["איזו מהטענות הבאות נכונה?", "מה צפוי לקרות במשק?", "מכאן ש:", "בנסיבות המתוארות, איזה מההיגדים הבאים הוא הנכון ביותר?"], r);

const cmArrows = (id: string, topic: string, draw: (r: Rng) => { policy: CmPolicy; state: CmState | null; pct?: number }) => (rng: Rng): SessionQuestion =>
  attempt(rng, (r) => {
    const { policy, state, pct } = draw(r);
    const real = state ?? (r() < 0.5 ? "unemployment" : "full");
    const out = cmOutcome(policy, real);
    const vars = shuffleWith<CmVar>(["Y", "r", "C", "I", "m", "P"], r).slice(0, 4 + Math.floor(r() * 2));
    const extra: Fact[] = [];
    if (real === "full" && policy === "g-bonds")
      extra.push(words("ההשקעה תקטן בדיוק בגובה הגידול בצריכה הציבורית", [["ההשקעה תקטן בפחות מהגידול בצריכה הציבורית", "cm-crowding"], ["ההשקעה תקטן ביותר מהגידול בצריכה הציבורית", "cm-crowding"]]));
    if (real === "full" && policy === "t-cut")
      extra.push(words("ההשקעה תקטן בגובה העלייה בצריכה הפרטית", [["ההשקעה לא תשתנה", "cm-crowding"], ["ההשקעה תקטן בפחות מהעלייה בצריכה הפרטית", "cm-crowding"]]));
    if (real === "unemployment" && (policy === "g-bonds" || policy === "t-cut"))
      extra.push(words("התוצר יגדל בפחות ממה שהמכפיל הקיינסיאני מנבא", [["התוצר יגדל בדיוק לפי המכפיל הקיינסיאני", "cm-simple"], ["המשק בהכרח יגיע לתעסוקה מלאה", "cm-simple"]]));
    if (pct)
      extra.push(words(`המחירים יעלו ב־${pct}% בדיוק`, [[`המחירים יעלו ב־${pct * 2}%`, "cm-prices"], [`המחירים יעלו בפחות מ־${pct}%`, "cm-prices"]]));
    // A size fact speaks about the same variable as its arrow; never put both in one choice.
    const clash: CmVar = real === "full" ? "I" : "Y";
    const facts = cmFacts(out, extra.length && !pct ? vars.filter((v) => v !== clash) : pct ? vars.filter((v) => v !== "P") : vars, extra);
    const deps = pick(CM_DEPS, r);
    return cmQuestion(
      {
        id,
        topic,
        prompt: `משק סגור מצוי ב${state ? stateText(state) : "שיווי משקל"}. ${deps}. ${cmPolicyText(policy, r, pct)}. ${cmAsk(r)}`,
        explanation: `${cmKind(policy)}${state ? ` ב${state === "full" ? "תעסוקה מלאה" : "אבטלה"}` : ". במדיניות מצמצמת התוצאה זהה באבטלה ובתעסוקה מלאה"}. ${cmProcess(policy, real)} בסיכום: ${(["Y", "r", "C", "I", "m", "P"] as CmVar[]).map((v) => cmSay(v, out[v])).join(", ")}.${pct ? ` כמות הכסף גדלה ב־${pct}%, ולכן המחירים עולים ב־${pct}% בדיוק.` : ""}`,
      },
      bookletChoices(r, facts),
    );
  });

const cmFiscalUnemployment = cmArrows("l5-fiscal-unemployment", "פיסקלית מרחיבה באבטלה", (r) => ({ policy: pick<CmPolicy>(["g-bonds", "g-bonds", "t-cut"], r), state: "unemployment" }));
const cmFiscalFull = cmArrows("l5-fiscal-full", "פיסקלית מרחיבה בתעסוקה מלאה", (r) => ({ policy: pick<CmPolicy>(["g-bonds", "g-bonds", "t-cut", "g-taxes"], r), state: "full" }));
const cmMonetaryUnemployment = cmArrows("l5-monetary-unemployment", "מוניטרית מרחיבה באבטלה", () => ({ policy: "money-up", state: "unemployment" }));
const cmMonetaryFull = cmArrows("l5-monetary-full", "מוניטרית מרחיבה בתעסוקה מלאה", (r) => ({ policy: "money-up", state: "full", pct: r() < 0.4 ? pick([3, 4, 5, 8, 10], r) : undefined }));
const cmContraction = cmArrows("l5-contraction", "מדיניות מצמצמת", (r) => ({ policy: pick<CmPolicy>(["g-cut", "t-up", "money-down", "money-down"], r), state: r() < 0.4 ? null : pick<CmState>(["unemployment", "full"], r) }));
const cmTaxFinanced = cmArrows("l5-tax-financed", "הוצאות במימון מסים", (r) => ({ policy: "g-taxes", state: pick<CmState>(["unemployment", "unemployment", "full"], r) }));

type CmAction = { text: string; dir: 1 | -1; fiscal: boolean };

const CM_ACTIONS: CmAction[] = [
  { text: "הגדלת הוצאות הממשלה", dir: 1, fiscal: true },
  { text: "הקטנת הוצאות הממשלה", dir: -1, fiscal: true },
  { text: "הורדת המסים הישירים הנגבים מהציבור", dir: 1, fiscal: true },
  { text: "העלאת המסים הישירים הנגבים מהציבור", dir: -1, fiscal: true },
  { text: "הגדלת תשלומי ההעברה לציבור", dir: 1, fiscal: true },
  { text: "הקטנת תשלומי ההעברה לציבור", dir: -1, fiscal: true },
  { text: "הגדלת ההשקעה הממשלתית בתשתיות", dir: 1, fiscal: true },
  { text: "קניית אג\"ח מהציבור על ידי הבנק המרכזי", dir: 1, fiscal: false },
  { text: "מכירת אג\"ח לציבור על ידי הבנק המרכזי", dir: -1, fiscal: false },
  { text: "הורדת שער הריבית המוניטרית", dir: 1, fiscal: false },
  { text: "העלאת שער הריבית המוניטרית", dir: -1, fiscal: false },
  { text: "הורדת יחס הרזרבה", dir: 1, fiscal: false },
  { text: "העלאת יחס הרזרבה", dir: -1, fiscal: false },
  { text: "קניית מט\"ח על ידי הבנק המרכזי", dir: 1, fiscal: false },
  { text: "מכירת מט\"ח על ידי הבנק המרכזי", dir: -1, fiscal: false },
];

/** Pairs of one fiscal and one monetary action (exercise 5, questions 3–4). */
function cmPairs(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const fiscal = CM_ACTIONS.filter((a) => a.fiscal);
    const monetary = CM_ACTIONS.filter((a) => !a.fiscal);
    const bothUp = r() < 0.5;
    const used = new Set<string>();
    const pair = (sameDir: boolean, dir?: 1 | -1) => {
      for (let i = 0; i < 50; i++) {
        const f = pick(fiscal.filter((a) => dir === undefined || a.dir === dir), r);
        const m = pick(monetary.filter((a) => (sameDir ? a.dir === f.dir : a.dir !== f.dir)), r);
        if (used.has(f.text + m.text)) continue;
        used.add(f.text + m.text);
        return r() < 0.5 ? `${f.text}, ${m.text}.` : `${m.text}, ${f.text}.`;
      }
      throw new Error("no fresh pair");
    };
    const right = bothUp ? pair(true, 1) : pair(true);
    const wrong: [string, SlipId][] = [pair(false), pair(false), pair(false), pair(false), pair(false)].map((t): [string, SlipId] => [t, "cm-direction"]);
    if (bothUp) wrong.push([pair(true, -1), "cm-direction"]);
    const prompt = bothUp
      ? `משק סגור מצוי באבטלה. בכל אחת מהתשובות מתוארים שני צעדים, אחד של הממשלה ואחד של הבנק המרכזי. באיזו תשובה שני הצעדים יגרמו לעלייה בתוצר הלאומי?`
      : pick([
          `בכל אחת מהתשובות הבאות מתוארות שתי פעולות, אחת של הממשלה ואחת של הבנק המרכזי. באיזו תשובה שתי הפעולות משפיעות על התעסוקה במשק באותו כיוון?`,
          `לפניך צורות שונות של מדיניות פיסקלית ומוניטרית במשק סגור המצוי באבטלה. באיזו תשובה מתוארים שני צעדים המשפיעים באותו כיוון על התוצר הלאומי?`,
        ], r);
    return cmQuestion(
      {
        id: "l5-pairs",
        topic: "פיסקלית ומוניטרית: כיוון",
        prompt,
        explanation: `לכל פעולה כותבים: כיוון, פיסקלית או מוניטרית, מרחיבה או מצמצמת, ומשווים רק את המילה האחרונה. מרחיבה: הגדלת הוצאות הממשלה, הורדת מסים, הגדלת תשלומי העברה (מס שלילי), הגדלת כמות הכסף (קניית אג"ח או מט"ח, הורדת יחס הרזרבה) או הורדת הריבית. מצמצמת: ההפך. ליחס הרזרבה (R) ולריבית (r) אותו כיוון השפעה. בתשובה הנכונה: ${right}${bothUp ? " שתיהן מרחיבות." : " שתיהן באותו כיוון."}`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

const CM_INSTRUMENTS: [string, string][] = [
  ["הגדלת הוצאות הממשלה", "הקטנת הוצאות הממשלה"],
  ["הפחתת המסים", "העלאת המסים"],
  ["קניית אג\"ח מהציבור על ידי הבנק המרכזי", "מכירת אג\"ח לציבור על ידי הבנק המרכזי"],
  ["הורדת הריבית המוניטרית", "העלאת הריבית המוניטרית"],
  ["הורדת יחס הרזרבה", "העלאת יחס הרזרבה"],
];

/** Which rule keeps the economy at full employment without gaps (exercise 5, question 5). */
function cmGapRule(rng: Rng): SessionQuestion {
  const [a, b, c] = shuffleWith(CM_INSTRUMENTS, rng);
  const rule = (up: string, down: string) => `${up} כאשר קיים פער דפלציוני, ו${down} כאשר קיים פער אינפלציוני.`;
  const right = rule(a[0], a[1]);
  const wrong: [string, SlipId][] = [
    [rule(a[1], a[0]), "cm-direction"],
    [rule(b[1], b[0]), "cm-direction"],
    [`${c[0]}, ללא קשר לסוג הפער שקיים במשק.`, "cm-direction"],
    [`${b[1]}, ללא קשר לסוג הפער שקיים במשק.`, "cm-direction"],
    [rule(c[1], c[0]), "cm-direction"],
  ];
  return cmQuestion(
    {
      id: "l5-gap-rule",
      topic: "מדיניות לפי סוג הפער",
      prompt: `איזו מהפעולות הבאות מתאימה למשק השואף להיות תמיד בתעסוקה מלאה, ללא פערים אינפלציוניים?`,
      explanation: `בפער דפלציוני Y* נמוך מ-Yf, ולכן צריך להעלות אותו: מדיניות מרחיבה. בפער אינפלציוני צריך להוריד את הביקוש: מדיניות מצמצמת. הנכונה: ${right}`,
    },
    singleChoices(rng, right, wrong),
  );
}

/** "Only if" questions without a stated starting state (exercise 5, question 19). */
function cmOnlyIf(rng: Rng): SessionQuestion {
  const kind = pick(["money-up", "g-bonds", "contraction"] as const, rng);
  const sets = {
    "money-up": {
      action: pick(["הבנק המרכזי יבצע עירוי חיצוני חיובי המגדיל את בסיס הכסף", "הבנק המרכזי יבצע פעולה המביאה להגדלת כמות הכסף", "הבנק המרכזי יוריד את יחס הרזרבה"], rng),
      trues: [
        "רק אם במצב המוצא המשק באבטלה, תהיה ירידה בשער הריבית ועלייה בהשקעה.",
        "רק אם במצב המוצא המשק בתעסוקה מלאה, תהיה עליית מחירים.",
        "בכל מקרה הצריכה הפרטית לא תקטן.",
      ],
      falses: [
        ["בכל מקרה שער הריבית ירד וההשקעה תגדל.", "cm-state"],
        ["בכל מקרה תהיה עליית מחירים.", "cm-prices"],
        ["הצריכה הפרטית עשויה לקטון.", "cm-c-rate"],
        ["אם המשק בתעסוקה מלאה, שער הריבית בסוף התהליך יהיה גבוה מבמצב המוצא.", "cm-state"],
        ["רק אם במצב המוצא המשק בתעסוקה מלאה, תהיה ירידה בשער הריבית.", "cm-state"],
        ["בכל מקרה התוצר הלאומי יעלה.", "cm-state"],
      ] as [string, SlipId][],
      why: "מוניטרית מרחיבה: באבטלה Y↑ r↓ C↑ I↑ ו-P לא משתנה. בתעסוקה מלאה רק המחירים עולים, וכל השאר חוזר למצב המוצא. לכן מה שקורה רק באבטלה או רק בתעסוקה מלאה מתאים ל\"רק אם\", ומה שנכון בשני המצבים מתאים ל\"בכל מקרה\".",
    },
    "g-bonds": {
      action: pick(["הממשלה תגדיל את הוצאותיה ותממן זאת במלווה מהציבור", "הממשלה תגדיל את הצריכה הציבורית במימון מכירת אג\"ח לציבור"], rng),
      trues: [
        "רק אם במצב המוצא המשק באבטלה, התוצר הלאומי יעלה.",
        "בכל מקרה שער הריבית יעלה וההשקעה תקטן.",
        "רק אם במצב המוצא המשק בתעסוקה מלאה, ההשקעה תקטן בדיוק בגובה הגידול בהוצאות הממשלה.",
      ],
      falses: [
        ["בכל מקרה התוצר הלאומי יעלה.", "cm-state"],
        ["בכל מקרה רמת המחירים תעלה.", "cm-prices"],
        ["רק אם במצב המוצא המשק באבטלה, שער הריבית יעלה.", "cm-only-if"],
        ["בכל מקרה כמות הכסף תגדל.", "cm-money"],
        ["רק אם במצב המוצא המשק בתעסוקה מלאה, הצריכה הפרטית תגדל.", "cm-c-rate"],
      ] as [string, SlipId][],
      why: "פיסקלית מרחיבה במלווה מהציבור: באבטלה Y↑ r↑ C↑ I↓. בתעסוקה מלאה Y ו-C לא משתנים, r↑, I↓ בדיוק בגובה ΔG ו-P↑. הריבית עולה וההשקעה יורדת בשני המצבים, ולכן \"רק אם\" עליהן לא נכון.",
    },
    contraction: {
      action: pick(["הבנק המרכזי יבצע עירוי חיצוני שלילי המקטין את בסיס הכסף", "הבנק המרכזי יעלה את יחס הרזרבה", "הבנק המרכזי ימכור אג\"ח לציבור"], rng),
      trues: ["בכל מקרה שער הריבית יעלה והתוצר הלאומי ירד.", "בכל מקרה ההשקעה תקטן.", "בכל מקרה הצריכה הפרטית תקטן."],
      falses: [
        ["רק אם במצב המוצא המשק בתעסוקה מלאה, תהיה עלייה בשער הריבית.", "cm-only-if"],
        ["רק אם במצב המוצא המשק באבטלה, התוצר הלאומי ירד.", "cm-only-if"],
        ["רק אם במצב המוצא המשק בתעסוקה מלאה, רמת המחירים תרד.", "cm-prices"],
        ["בכל מקרה שער הריבית ירד.", "cm-direction"],
        ["אם המשק בתעסוקה מלאה, התוצר לא ישתנה ורק המחירים ירדו.", "cm-prices"],
      ] as [string, SlipId][],
      why: "מדיניות מצמצמת היא ההפך מעמודת האבטלה, בכל מצב מוצא: Y↓ r↑ C↓ I↓ m↓, והמחירים לא יורדים. התוצאה זהה בשני המצבים, ולכן תשובה שמתחילה ב\"רק אם\" נפסלת.",
    },
  }[kind];
  return cmQuestion(
    {
      id: "l5-only-if",
      topic: "רק אם או בכל מקרה",
      prompt: `נתון משק סגור, שבו הביקוש לכסף תלוי ברמת התוצר הלאומי ובשער הריבית, הצריכה הפרטית תלויה בהכנסה הפנויה בלבד וההשקעה תלויה בשער הריבית בלבד. לא ידוע אם המשק באבטלה או בתעסוקה מלאה. אם ${sets.action}, איזה מההיגדים הבאים הוא הנכון ביותר?`,
      explanation: `${sets.why} כשלא נאמר מה מצב המוצא, בודקים פעם באבטלה ופעם בתעסוקה מלאה.`,
    },
    statementChoices(rng, [[pick(sets.trues, rng), "cm-only-if"]], sets.falses),
  );
}

/** Which policy can work, or which model (lesson example 7, exercise 5 question 20). */
function cmModel(rng: Rng): SessionQuestion {
  if (rng() < 0.5) {
    const simple: [string, SlipId][] = [
      ["הביקוש לכסף אינו תלוי ברמת התוצר.", "cm-model"],
      ["הבנק המרכזי שומר על שער הריבית קבוע.", "cm-model"],
      ["גם הצריכה הפרטית וגם ההשקעה אינן תלויות בשער הריבית.", "cm-model"],
    ];
    const notSimple: [string, SlipId][] = [
      ["ההשקעה אינה תלויה בתוצר הלאומי.", "cm-model"],
      ["הצריכה הפרטית תלויה בהכנסה הפנויה בלבד.", "cm-model"],
      ["הביקוש לכסף תלוי בתוצר ובשער הריבית.", "cm-model"],
      ["ההשקעה תלויה בשער הריבית בלבד.", "cm-model"],
      ["הבנק המרכזי שומר על יחס רזרבה קבוע.", "cm-model"],
      ["הצריכה הפרטית אינה מושפעת משינויים בשער הריבית.", "cm-model"],
    ];
    const right = pick(simple, rng)[0];
    return cmQuestion(
      {
        id: "l5-model",
        topic: "זיהוי המודל",
        prompt: `ברירת המחדל בשאלות על משק סגור היא המודל המשולב. איזה מהנתונים הבאים מראה ששוק הכסף לא משפיע, כלומר שמדובר במודל הפשוט?`,
        explanation: `שלושה משפטים מנתקים את שוק הכסף: (1) הביקוש לכסף אינו תלוי בתוצר; (2) הבנק המרכזי שומר על ריבית קבועה; (3) גם C וגם I אינן תלויות בריבית. "ההשקעה אינה תלויה בתוצר" פירושו MPI = 0, וזה משהו אחר.`,
      },
      singleChoices(rng, right, notSimple),
    );
  }
  const cases = [
    { text: "הביקושים להשקעה ולצריכה הפרטית אינם מושפעים משער הריבית", only: true },
    { text: "ההשקעה הנקייה במשק קבועה ואינה מושפעת משינויים בשער הריבית או בתוצר הלאומי, והצריכה הפרטית תלויה בהכנסה הפנויה בלבד", only: true },
    { text: "הצריכה הפרטית תלויה בהכנסה הפנויה בלבד, וההשקעה תלויה בשער הריבית בלבד", only: false },
  ];
  const c = pick(cases, rng);
  const all: [string, SlipId][] = [
    ["גם מדיניות מוניטרית מרחיבה וגם מדיניות פיסקלית מרחיבה עשויות להביא את המשק לתעסוקה מלאה.", "cm-model"],
    ["רק מדיניות פיסקלית מרחיבה תוכל להביא את המשק לתעסוקה מלאה.", "cm-model"],
    ["רק מדיניות מוניטרית מרחיבה תוכל להביא את המשק לתעסוקה מלאה.", "cm-model"],
    ["רק מדיניות משולבת, פיסקלית ומוניטרית במקביל, תוכל להביא את המשק לתעסוקה מלאה.", "cm-model"],
    ["שום מדיניות לא תוכל להביא את המשק לתעסוקה מלאה.", "cm-model"],
    ["מדיניות מוניטרית מרחיבה תביא את המשק לתעסוקה מלאה, אם הנטייה השולית לצרוך גבוהה מאוד.", "cm-model"],
  ];
  const right = c.only ? all[1][0] : all[0][0];
  return cmQuestion(
    {
      id: "l5-model",
      topic: "איזו מדיניות תעבוד",
      prompt: `משק סגור מצוי בשיווי משקל באבטלה. ידוע כי ${c.text}. איזו מהתשובות הבאות היא הנכונה ביותר?`,
      explanation: c.only
        ? "מדיניות מוניטרית פועלת דרך הריבית: m↑ → r↓ → I↑. כאן ההשקעה (והצריכה) לא מושפעות מהריבית, ולכן הריבית יורדת ושום דבר לא קורה לביקוש. מדיניות פיסקלית מרחיבה מעלה את AD ישירות, ואין דחיקה של ההשקעה. לכן רק מדיניות פיסקלית תעבוד."
        : "במודל המשולב ההשקעה תלויה בריבית. מדיניות מוניטרית מרחיבה מורידה את הריבית ומעלה את ההשקעה ואת התוצר, ומדיניות פיסקלית מרחיבה מעלה את AD ישירות. שתיהן יכולות להביא את המשק לתעסוקה מלאה.",
    },
    singleChoices(rng, right, all.filter(([t]) => t !== right)),
  );
}

/** Spending financed by bonds against taxes (lesson example 3). */
function cmAlternatives(rng: Rng): SessionQuestion {
  const trues: [string, SlipId][] = [
    ["הדרך שפוגעת פחות בהשקעה היא מימון במסים.", "cm-crowding"],
    ["בחלופת האג\"ח התוצר יגדל יותר מאשר בחלופת המסים.", "cm-crowding"],
    ["בשתי החלופות שער הריבית יעלה, ובחלופת האג\"ח הוא יעלה יותר.", "cm-crowding"],
    ["הצריכה הפרטית תגדל בחלופת האג\"ח ותקטן בחלופת המסים.", "cm-c-rate"],
    ["באף אחת מהחלופות המשק לא יגיע לשיווי משקל בתעסוקה מלאה.", "cm-simple"],
  ];
  const falses: [string, SlipId][] = [
    ["בשתי החלופות התוצר יגדל באותה מידה.", "cm-crowding"],
    ["חלופת המסים תביא לעלייה גדולה יותר בתוצר.", "keynes-balanced"],
    ["בחלופת האג\"ח המשק יגיע לשיווי משקל בתעסוקה מלאה.", "cm-simple"],
    ["הצריכה הפרטית תגדל בשתי החלופות.", "cm-c-rate"],
    ["בחלופת המסים ההשקעה לא תשתנה.", "cm-crowding"],
    ["הדרך שפוגעת פחות בהשקעה היא מימון באג\"ח.", "cm-crowding"],
    ["בחלופת המסים כמות הכסף תקטן.", "cm-money"],
    ["בחלופת המסים התוצר לא ישתנה, כי המסים מקזזים את ההוצאה.", "keynes-balanced"],
  ];
  return cmQuestion(
    {
      id: "l5-alternatives",
      topic: "מימון במסים מול אג\"ח",
      prompt: `משק סגור מצוי בשיווי משקל באבטלה. ${pick(CM_DEPS, rng)}. הממשלה מעוניינת להגדיל את הצריכה הציבורית בגובה הפער הדפלציוני, ושוקלת שתי דרכי מימון: (I) להטיל מס על משקי הבית בסכום התוספת; (II) למכור לציבור אגרות חוב בסכום התוספת. איזה מההיגדים הבאים הוא הנכון ביותר?`,
      explanation: `חלופה II (אג"ח): G↑ → AD↑ → Y*↑ → Ld↑ → r↑ → I↓. התוצר עולה, אבל ההשקעה מקזזת ולכן המשק נשאר באבטלה. C עולה עם התוצר. חלופה I (מסים): C יורדת בגלל המס, ולכן AD עולה רק מעט, Y עולה פחות, Ld עולה פחות, r עולה פחות ו-I יורדת פחות. ההכנסה הפנויה (Y − T) יורדת, ולכן C קטנה. בשתי החלופות כמות הכסף והמחירים לא משתנים.`,
    },
    statementChoices(rng, [pick(trues, rng)], falses),
  );
}

/** Spending equal to the deflationary gap, with numbers (exercise 5, questions 7–9). */
function cmNumeric(rng: Rng): SessionQuestion {
  return attempt(rng, (r) => {
    const mpc = pick([0.5, 0.6, 0.75, 0.8, 0.9], r);
    const k = r2(1 / (1 - mpc));
    const balanced = r() < 0.45;
    if (!balanced) {
      const gap = pick(steps(20, 200, 10), r);
      const dy = r2(gap * k);
      const dc = r2(mpc * dy);
      if (!tenths(dc)) return null;
      const right = pick([
        `בשל עליית הריבית וירידת ההשקעה, המשק יישאר באבטלה, אבל ברמת תעסוקה גבוהה מזו שבמצב המוצא. הצריכה הפרטית תגדל בפחות מ־${money(dc)}.`,
        `התוצר הלאומי יגדל בפחות מ־${money(dy)}, שער הריבית יעלה וההשקעה תקטן.`,
      ], r);
      const wrong: [string, SlipId][] = [
        [`המשק יגיע לשיווי משקל בתעסוקה מלאה, והצריכה הפרטית תגדל ב־${money(dc)}.`, "cm-simple"],
        ["עליית התוצר תגרום לעלייה בצריכה הפרטית ובהשקעה, אבל המשק לא יגיע לשיווי משקל בתעסוקה מלאה.", "cm-i-rate"],
        ["התוצר הלאומי יגדל ותתרחש במשק עליית מחירים, שתביא לעלייה בשער הריבית ולירידה בהשקעה.", "cm-prices"],
        [`לא ניתן לדעת אם המשק יגיע לתעסוקה מלאה, אבל הצריכה הפרטית בהכרח תגדל ב־${money(dc)}.`, "cm-simple"],
        [`התוצר הלאומי יגדל בדיוק ב־${money(dy)}, וההשקעה לא תשתנה.`, "cm-crowding"],
      ];
      return cmQuestion(
        {
          id: "l5-numeric",
          topic: "בגובה הפער הדפלציוני",
          prompt: `משק סגור נמצא באבטלה. הצריכה הפרטית אינה מושפעת משינויים בשער הריבית, וההשקעה אינה תלויה בתוצר. הנטייה השולית לצרוך היא ${dec(mpc)}. הממשלה החליטה להגדיל את הוצאותיה בגובה הפער הדפלציוני, שעומד כיום על ${money(gap)} מיליון ₪, ולממן את הגידול במכירת אג"ח לציבור. איזו מהטענות הבאות נכונה?`,
          explanation: `k = 1 ÷ (1 − ${dec(mpc)}) = ${dec(k)}. לפי המודל הפשוט: ΔY = ${money(gap)} × ${dec(k)} = ${money(dy)}, וזה בדיוק פער התוצר, ו-ΔC = ${dec(mpc)} × ${money(dy)} = ${money(dc)}. אבל במודל המשולב Y↑ → Ld↑ → r↑ → I↓, ולכן AD עולה בפחות מ־${money(gap)}, התוצר עולה בפחות מ־${money(dy)}, המשק נשאר באבטלה (עם יותר תעסוקה) ו-C עולה בפחות מ־${money(dc)}. מכירת אג"ח בידי הממשלה לא משנה את כמות הכסף.`,
        },
        singleChoices(r, right, wrong),
      );
    }
    const x = pick(steps(50, 500, 50), r);
    const kx = r2(x * k);
    const right = pick([
      `התוצר הלאומי יגדל בפחות מ־${money(x)} והמשק יישאר באבטלה. ההשקעה והצריכה הפרטית יקטנו.`,
      `התוצר הלאומי יגדל אך המשק יישאר באבטלה. ההשקעה במשק והצריכה הפרטית ירדו.`,
    ], r);
    const wrong: [string, SlipId][] = [
      [`התוצר הלאומי יגדל ב־${money(x)} בדיוק, והמשק יגיע לתעסוקה מלאה.`, "cm-simple"],
      ["משום שהמימון הוא במסים, לא יחול כל שינוי בתוצר הלאומי.", "keynes-balanced"],
      [`אם המכפיל הקיינסיאני הוא ${dec(k)}, התוצר הלאומי יגדל ב־${money(kx)}.`, "keynes-balanced"],
      ["המשק יגיע לתעסוקה מלאה ללא עליית מחירים, והצריכה הפרטית תישאר ללא שינוי.", "cm-simple"],
      ["הצריכה הפרטית תגדל בעקבות העלייה בתוצר, וההשקעה תרד בעקבות העלייה בריבית.", "cm-c-rate"],
      ["בשל העלאת המסים, התוצר לא ישתנה, הצריכה הפרטית תקטן וההשקעה לא תשתנה.", "keynes-balanced"],
    ];
    return cmQuestion(
      {
        id: "l5-numeric",
        topic: "תקציב מאוזן במודל המשולב",
        prompt: `במשק סגור פער התוצר עומד על ${money(x)}, והנטייה השולית לצרוך היא ${dec(mpc)}. ההשקעה במשק תלויה בשער הריבית בלבד, והצריכה הפרטית אינה תלויה בריבית. הממשלה הגדילה את הוצאותיה בגובה פער התוצר, תוך שמירה על תקציב מאוזן. איזו מהטענות הבאות נכונה?`,
          explanation: `תקציב מאוזן: ΔG = ΔT = ${money(x)}. לפי המודל הפשוט: C יורדת ב־${dec(mpc)} × ${money(x)} = ${money(r2(mpc * x))}, ΔAD = ${money(r2((1 - mpc) * x))}, k = ${dec(k)}, ולכן ΔY = ${money(x)} בדיוק, ו-C לא משתנה. במודל המשולב Y↑ → Ld↑ → r↑ → I↓, ולכן התוצר עולה בפחות מ־${money(x)} והמשק נשאר באבטלה. ההכנסה הפנויה ΔY − ${money(x)} שלילית, ולכן C קטנה, וגם I קטנה.`,
      },
      singleChoices(r, right, wrong),
    );
  });
}

/** True and false statements on the money market and policy (lesson theory). */
function cmConcepts(rng: Rng): SessionQuestion {
  const trues: [string, SlipId][] = [
    ["עקומת הביקוש לכסף יורדת משמאל לימין: ככל שהריבית נמוכה יותר, רוצים להחזיק יותר כסף נזיל.", "cm-concept"],
    ["היצע הכסף הוא קו אנכי, כי הבנק המרכזי קובע את כמות הכסף.", "cm-concept"],
    ["כשהתוצר עולה, כל עקומת הביקוש לכסף זזה ימינה והריבית עולה.", "cm-concept"],
    ["עליית מחירים מקטינה את m/P, היצע הכסף זז שמאלה והריבית עולה.", "cm-concept"],
    ["ממשלה שמממנת הוצאות במכירת אג\"ח לציבור לא משנה את כמות הכסף.", "cm-money"],
    ["פער אינפלציוני חייב להיסגר: אין שיווי משקל מעל תעסוקה מלאה.", "cm-concept"],
    ["העלאת יחס הרזרבה מקטינה את מכפיל הפקדונות ואת כמות הכסף, ולכן היא מדיניות מוניטרית מצמצמת.", "cm-direction"],
    ["הגדלת הוצאות הממשלה במימון מסים היא עדיין מדיניות מרחיבה, אבל חלשה יותר.", "cm-direction"],
  ];
  const falses: [string, SlipId][] = [
    ["עקומת הביקוש לכסף עולה משמאל לימין: ככל שהריבית גבוהה יותר, רוצים להחזיק יותר כסף נזיל.", "cm-concept"],
    ["כשהתוצר עולה, היצע הכסף זז ימינה.", "cm-concept"],
    ["ממשלה שמממנת הוצאות במכירת אג\"ח לציבור מקטינה את כמות הכסף.", "cm-money"],
    ["במשק בתעסוקה מלאה יכול להתקיים שיווי משקל עם פער אינפלציוני.", "cm-concept"],
    ["הגדלת תשלומי ההעברה היא מדיניות פיסקלית מצמצמת.", "cm-direction"],
    ["העלאת יחס הרזרבה היא מדיניות מוניטרית מרחיבה.", "cm-direction"],
    ["הגדלת הוצאות הממשלה במימון מסים בסכום זהה אינה משפיעה על התוצר.", "keynes-balanced"],
    ["הביקוש לכסף כולל גם פקדונות לטווח ארוך, מניות ואג\"ח.", "cm-concept"],
    ["במודל המשולב, מדיניות מצמצמת בתעסוקה מלאה מורידה את המחירים בלבד.", "cm-prices"],
    ["ההשפעה החוזרת של הריבית על ההשקעה באבטלה חזקה מההשפעה הראשונית, ולכן התוצר יורד.", "cm-crowding"],
  ];
  return cmQuestion(
    {
      id: "l5-concepts",
      topic: "שוק הכסף",
      prompt: pick(["איזה מההיגדים הבאים, העוסקים בשוק הכסף ובמודל המשולב, הוא הנכון ביותר?", "איזו מהטענות הבאות על המודל המשולב נכונה?"], rng),
      explanation: `בשוק הכסף נקבעת ריבית שיווי המשקל: הביקוש לכסף נזיל (Ld) יורד משמאל לימין, וההיצע (m/P) הוא קו אנכי שהבנק המרכזי קובע. Y↑ מזיז את Ld ימינה, ו-P↑ מזיז את m/P שמאלה; בשני המקרים הריבית עולה. כמות הכסף משתנה רק כשהבנק המרכזי פועל. פער אינפלציוני תמיד נסגר. ההשפעה החוזרת באבטלה רק מקזזת.`,
    },
    statementChoices(rng, [pick(trues, rng)], falses),
  );
}

/* ---------- registry ---------- */

const registry: Record<string, ((rng: Rng) => SessionQuestion)[]> = {
  [L1]: [
    vaClosed,
    vaGovernment("l1-va-government", L1, false),
    reportsFromTaxes,
    reportsFromNationalSaving,
    reportsFromDisposable,
    nationalIncome,
    signs,
    savingSign,
    closedEconomy,
    nationalIncomeNumber,
    grossNet,
    netTaxes,
    sourcesAndUses,
  ],
  [L2]: [
    household,
    householdSaving,
    oneLevel,
    twoLevelStatements,
    functionConcepts,
    twoLevels,
    mpcAtLevel,
    linearAt,
    linearTable,
    nextStep,
    transfer,
    vaGovernment("l2-review-va", L2, true),
    reviewReports,
    incomeFall,
  ],
  [L3]: [
    kEquilibrium,
    kGaps,
    kSummaryGap,
    kSpending,
    kTaxes,
    kBalanced,
    kAutonomousC,
    kPolicy,
    kCompare,
    kFullEmployment,
  ],
  [L4]: [pEquilibrium(false), pEquilibrium(true), pChange, pMultiplier, bBasic, bReserveChange, bInjection(true), bInjection(false), bOffset, bConcepts, pFixedTax, pBalancedProp, pGapPolicy, pImportFromK, pFullEmployment, bTwoInjections, bWhichFalse, bOffsetMixed, bRatioToHold, bRatioAndCash, pGapBudget, bLevelsWhichFalse],
  [L5]: [cmFiscalUnemployment, cmFiscalFull, cmMonetaryUnemployment, cmMonetaryFull, cmContraction, cmTaxFinanced, cmPairs, cmGapRule, cmOnlyIf, cmModel, cmAlternatives, cmNumeric, cmConcepts],
};

export function generateForLesson(lessonId: string, rng: Rng): SessionQuestion[] {
  return (registry[lessonId] ?? []).map((template) => template(rng));
}

const idCache = new Map<string, string[]>();

export function templateIds(lessonId: string) {
  let ids = idCache.get(lessonId);
  if (!ids) {
    ids = generateForLesson(lessonId, mulberry32(1)).map((question) => question.id);
    idCache.set(lessonId, ids);
  }
  return ids;
}

/** A fresh draw of one template, with new numbers. Null when the id is not a template. */
export function generateOne(lessonId: string, templateId: string, rng: Rng): SessionQuestion | null {
  const index = templateIds(lessonId).indexOf(templateId);
  if (index < 0) return null;
  return registry[lessonId][index](rng);
}

/** Every question id practice can produce. Records under any other id are stale. */
export function liveQuestionIds() {
  return new Set(Object.keys(registry).flatMap((lessonId) => templateIds(lessonId)));
}
