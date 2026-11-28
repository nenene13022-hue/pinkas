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
    const value = make(cursor);
    if (value) return value;
    cursor = child(cursor);
  }
  throw new Error("could not draw a consistent question");
}

/* ---------- statements ---------- */

export const NONE = "כל התשובות האחרות שגויות";

type Wrong = { text: string; slip: SlipId };
type Fact = { right: string; wrong: Wrong[] };
/** A wrong figure, and the slip that produces it. */
type W = [number, SlipId];

function uniqueWrongs(right: string, items: Wrong[]) {
  const seen = new Set<string>([right]);
  return items.filter((item) => (seen.has(item.text) ? false : (seen.add(item.text), true)));
}

/** A labelled figure, with the wrong figures typical slips would give. */
function fact(label: string, value: number, wrongs: W[], format = money, positive = false): Fact {
  const say = (item: number) => (label.endsWith("ב") ? `${label}־${format(item)}` : `${label} ${format(item)}`);
  const right = say(value);
  return {
    right,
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
function bookletChoices(rng: Rng, facts: Fact[], per = 3): Built {
  const usable = facts.filter((item) => item.wrong.length > 0);
  if (usable.length === 0) throw new Error("no fact can be made false");
  const size = Math.min(per, facts.length);
  const roll = rng();
  const mode = roll < 0.15 ? "none-correct" : roll < 0.35 ? "none-wrong" : "plain";
  const truth = sentence(rng, facts, size);
  const need = mode === "none-wrong" ? 3 : 4;
  const keys = new Set([truth.key]);
  const falses: Option[] = [];
  for (let index = 0; index < 600 && falses.length < need; index += 1) {
    const option = sentence(rng, facts, size, pick(usable, rng));
    if (keys.has(option.key)) continue;
    keys.add(option.key);
    falses.push(option);
  }
  if (falses.length < need) throw new Error("not enough distinct false statements");
  if (mode === "none-correct") {
    return { choices: [...falses.map((item) => item.text), NONE], answer: 4, slips: [...falses.map((item) => item.slip), null] };
  }
  const body = shuffleWith([truth, ...falses], rng);
  const options = mode === "none-wrong" ? [...body, { text: NONE, key: NONE, slip: "missed-true" as SlipId }] : body;
  return {
    choices: options.map((item) => item.text),
    answer: options.indexOf(truth),
    slips: options.map((item) => (item === truth ? null : item.slip)),
  };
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

const ASK = "בנתונים אלו בלבד, איזו מהטענות הבאות נכונה?";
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
        prompt: `במשק קיימות שתי פירמות ואין במשק ממשלה. בשנה מסוימת הסתכמו מכירות פירמה א' ב־${money(salesA)} ש"ח, ${invA ? `מלאי הפירמה גדל ב־${money(invA)} ש"ח` : "בלי שינוי במלאי"}, והיא לא ביצעה רכישות. באותה שנה רכשה פירמה ב' מפירמה א' סחורה בשווי ${money(purchasesB)} ש"ח, ומכרה סחורה בשווי ${money(salesB)} ש"ח. מלאי פירמה ב' גדל ב־${money(invB)} ש"ח. ${ASK}`,
        explanation: `ערך מוסף = מכירות + גידול במלאי − רכישות. פירמה א': ${money(vaA)}. פירמה ב': ${money(salesB)} + ${par(invB)} − ${money(purchasesB)} = ${money(vaB)}. Y = ${money(y)}. I = סך הגידול במלאי = ${money(inv)}. C = סך המכירות פחות הרכישות = ${money(salesA + salesB)} − ${money(purchasesB)} = ${money(c)}. בדיקה: C + I = ${money(c + inv)} = Y.`,
      },
      bookletChoices(r, facts, 3),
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
          prompt: `במשק קיימות שתי פירמות וממשלה. בשנה מסוימת הסתכמו מכירות פירמה א' ב־${money(salesA)} ש"ח${invA ? ` ומלאי הפירמה גדל ב־${money(invA)} ש"ח` : ", בלי שינוי במלאי"}. לפירמה א' לא היו רכישות${withFirmWages ? `, והיא שילמה לעובדיה שכר של ${money(firmWages)} ש"ח` : ""}. פירמה ב' רכשה מפירמה א' סחורה בשווי ${money(purchasesB)} ש"ח, מכרה סחורה בשווי ${money(salesB)} ש"ח, ומלאי פירמה ב' גדל ב־${money(invB)} ש"ח. הממשלה שילמה לעובדיה משכורות בסך ${money(wages)} ש"ח ורכשה מהפירמות סחורות בשווי ${money(govPurchases)} ש"ח. ${ASK}`,
          explanation: `ערך מוסף א' = ${money(vaA)}. ערך מוסף ב' = ${money(salesB)} + ${par(invB)} − ${money(purchasesB)} = ${money(vaB)}. Y = סכום הערכים המוספים + שכר הממשלה = ${money(vaA)} + ${par(vaB)} + ${par(wages)} = ${money(y)}. רכישות הממשלה לא נכנסות ל-Y.${withFirmWages ? " שכר הפירמה כבר בתוך הערך המוסף, ולכן מתעלמים ממנו." : ""} G = ${money(wages)} + ${par(govPurchases)} = ${money(g)}. I = ${money(inv)}. C = ${money(sales)} − ${money(purchasesB)} − ${money(govPurchases)} = ${money(c)}. בדיקה: C + G + I = ${money(c + g + inv)} = Y.`,
        },
        bookletChoices(r, facts, 3),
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
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח: תוצר לאומי – ${money(y)}, חיסכון אישי – ${money(sp)}, צריכה ציבורית – ${money(g)}, ${tradeLabel} – ${money(tradeValue)}, מסים ישירים (מס הכנסה ומס חברות) – ${money(td)}, תשלומי העברה (קצבאות וכו') – ${money(tr)}. ${DEFAULTS} ${ASK}`,
        explanation: `TN = ${money(td)} − ${money(tr)} = ${money(tn)}. מתחילים בתקציב, שבו נעלם אחד: G = TN + BD, ולכן BD = ${money(-sg)} ו-SG = ${money(sg)} (${budgetText(sg)}). יצירת הון: I = SP + SB + SG + (IM − EX) = ${money(sp)} + 0 + ${par(sg)} + ${par(surplus)} = ${money(inv)}. מקורות ושימושים: C = Y + (IM − EX) − G − I = ${money(c)}. YD = Y − TN = ${money(yd)}, וגם C + SP = ${money(c + sp)}. ההשקעה הנקייה של המשק = SP + SB + SG = ${money(national)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb: 0, sg, tn, surplus }, [
          ["TN", `מסים נטו = מסים ישירים − תשלומי העברה = ${money(td)} − ${money(tr)} = ${money(tn)}.`],
          ["BD", `בתקציב נשאר נעלם אחד: BD = G − TN = ${money(g)} − ${money(tn)} = ${money(-sg)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["I", `ביצירת הון: I = ${money(sp)} + 0 + ${par(sg)} + ${par(surplus)} = ${money(inv)}.`],
          ["C", `במקורות ושימושים: C = ${money(y)} + ${par(surplus)} − ${money(g)} − ${money(inv)} = ${money(c)}.`],
        ]),
      },
      bookletChoices(r, facts, 3),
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
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח: ${dataLine([
          ["צריכה פרטית", c],
          ["חיסכון אישי", sp],
          ["השקעה נקייה של המשק", national],
          tradeData(surplus),
          ["מס הכנסה", incomeTax],
          ["מס חברות", corpTax],
          ["דמי אבטלה וקצבאות", tr],
        ])}. ${DEFAULTS} ${ASK}`,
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
      bookletChoices(r, facts, 3),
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
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח: ${dataLine([
          ["צריכה ציבורית", g],
          ["חיסכון אישי", sp],
          ["השקעה נקייה של המשק", national],
          tradeData(surplus),
          ["הכנסה פנויה", yd],
        ])}. ${DEFAULTS} ${ASK}`,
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
      bookletChoices(r, facts, 3),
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
        prompt: `להלן נתונים מתוך מערכת החשבונאות הלאומית של משק פתוח: ${dataLine([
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
        ])}. במשק זה אין פחת ולא קיימים מסים עקיפים וסובסידיות. ${ASK}`,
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
      bookletChoices(r, facts, 3),
    );
  });
}

const SIGN_CONDITIONS = [
  { text: "החיסכון האישי גדול מההשקעה הנקייה במשק, וכל רווחי הפירמות חולקו", sign: -1, why: "SP > I ו-SB = 0" },
  { text: "ההשקעה הנקייה במשק גדולה מהחיסכון האישי, וכל רווחי הפירמות חולקו", sign: 1, why: "I > SP ו-SB = 0" },
  { text: "סכום החיסכון האישי והחיסכון העסקי גדול מההשקעה הנקייה במשק", sign: -1, why: "SP + SB > I" },
  { text: "ההשקעה הנקייה במשק גדולה מסכום החיסכון האישי והחיסכון העסקי", sign: 1, why: "I > SP + SB" },
] as const;

const SIGN_NAMES = {
  budget: { up: "עודף בתקציב הממשלה", down: "גירעון בתקציב הממשלה" },
  trade: { up: "עודף יבוא", down: "עודף יצוא" },
} as const;

function signs(rng: Rng): SessionQuestion {
  const condition = pick(SIGN_CONDITIONS, rng);
  const s = condition.sign;
  const statements: { text: string; true: boolean }[] = [];
  for (const known of ["budget", "trade"] as const) {
    const other = known === "budget" ? "trade" : "budget";
    for (const a of [1, -1] as const) {
      for (const b of [1, -1] as const) {
        statements.push({
          text: `אם במשק יש ${SIGN_NAMES[known][a > 0 ? "up" : "down"]}, בהכרח יש ${SIGN_NAMES[other][b > 0 ? "up" : "down"]}.`,
          true: a === -s && b === s,
        });
      }
    }
  }
  const truths = statements.filter((item) => item.true).map((item) => item.text);
  const falses = shuffleWith(
    statements.filter((item) => !item.true).map((item) => item.text),
    rng,
  );
  const noneCorrect = rng() < 0.2;
  const choices = noneCorrect
    ? [...falses.slice(0, 4), NONE]
    : [...shuffleWith([pick(truths, rng), ...falses.slice(0, 3)], rng), NONE];
  const answer = noneCorrect ? 4 : choices.findIndex((choice) => truths.includes(choice));
  const slips = choices.map((choice, index): SlipId | null =>
    index === answer ? null : choice === NONE ? "missed-true" : "necessarily",
  );
  const sum = s < 0 ? "שלילי" : "חיובי";
  return question(
    {
      id: "l1-signs",
      lessonId: L1,
      topic: "בהכרח, בלי מספרים",
      prompt: `במשק פתוח ידוע כי ${condition.text}. איזו מהטענות הבאות נכונה?`,
      explanation: `מדוח יצירת ההון: I = SP + SB + SG + (IM − EX). כאן ${condition.why}, ולכן SG + (IM − EX) ${sum}. כשסכום של שני נעלמים ${sum} ואחד מהם ${s < 0 ? "חיובי" : "שלילי"}, השני חייב להיות ${sum}. אם אחד מהם ${sum}, השני יכול להיות כל דבר. הטענות הנכונות בהכרח: ${truths.join(" ")}${noneCorrect ? " אף אחת מהן לא מופיעה, ולכן כל התשובות האחרות שגויות." : ""}`,
    },
    { choices, answer, slips },
  );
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
        prompt: `במשק סגור התוצר הלאומי הגולמי הוא ${money(yGross)}, ההשקעה הגולמית במשק ${money(iGross)}, והצריכה הציבורית ${money(g)}. הפחת במשק הוא ${money(depreciation)}. ${ASK}`,
        explanation: `ההבדל בין גולמי לנקי הוא הפחת, והוא חל רק על Y ועל I, אותו פחת. Y נקי = ${money(yGross)} − ${money(depreciation)} = ${money(yNet)}. I נקי = ${money(iGross)} − ${money(depreciation)} = ${money(iNet)}. C = Y − G − I = ${money(c)} בשתי השפות, ו-G לא משתנה. בדיקה בנקי: C + G + I = ${money(c + g + iNet)}.`,
      },
      bookletChoices(r, facts, 3),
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
        prompt: `להלן נתונים על משק: ${dataLine([
          ["תוצר לאומי", y],
          ["מסים ישירים", td],
          ["תשלומי העברה", tr],
          ["מסים עקיפים", ti],
          ["סובסידיות", subsidies],
          ["צריכה ציבורית", g],
        ])}. ${DEFAULTS} ${ASK}`,
        explanation: `TDn = ${money(td)} − ${money(tr)} = ${money(tdn)}. TIn = ${money(ti)} − ${money(subsidies)} = ${money(tin)}. TN = ${money(tn)}. G = TN + BD, ולכן SG = ${money(sg)} (${budgetText(sg)}). YD = Y − TN − SB = ${money(yd)}.`,
      },
      bookletChoices(r, facts, 3),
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
        prompt: `להלן נתונים על משק פתוח: ${dataLine([
          ["תוצר לאומי נקי", y],
          ["צריכה פרטית", c],
          ["צריכה ציבורית", g],
          ["יבוא", im],
          ["יצוא", ex],
          ["מסים נטו", tn],
        ])}. ${DEFAULTS} ${ASK}`,
        explanation: `Y + IM = C + G + I + EX, ולכן I = ${money(y)} + ${par(im)} − ${money(c)} − ${money(g)} − ${money(ex)} = ${money(inv)}. IM − EX = ${money(surplus)}: ${tradeText(surplus)}. SG = TN − G = ${money(sg)} (${budgetText(sg)}). יצירת הון: SP + SB + SG + IM = I + EX, ולכן SP = ${money(sp)}. YD = Y − TN = ${money(yd)}, וגם C + SP = ${money(c + sp)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb: 0, sg, tn, surplus, im, ex }, [
          ["I", `במקורות ושימושים: I = Y + IM − C − G − EX = ${money(inv)}.`],
          ["BD", `בתקציב: BD = G − TN = ${money(-sg)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["SP", `ביצירת הון: SP = I + EX − SG − IM = ${money(sp)}.`],
        ]),
      },
      bookletChoices(r, facts, 3),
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
        prompt: `נתוני משפחה לשנה האחרונה. הכנסות: ${income.join(", ")}. הוצאות: ${spending.join(", ")}. ${ASK}`,
        explanation: `YD = ${rentIn ? "שכר + הון + קצבאות + שכירות שהתקבלה" : "שכר + הון + קצבאות"} = ${money(yd)}${capital < 0 ? " (הפסד הון מורידים)" : ""}. C כולל רק שימוש סופי: מזון וביגוד, ריבית ששולמה${rentOut ? " ושכר דירה ששולם" : ""} = ${money(c)}. קרן המשכנתה, מניות${used ? " ומוצר משומש" : ""} לא נכנסים ל-C. SP = YD − C = ${money(sp)}.`,
      },
      bookletChoices(r, facts, 3),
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
      fact("הנטייה השולית לצרוך", mpc, [[apc1 / 100, "avg-vs-marginal"], [mps, "consume-vs-save"], [Number((dc / (yd1 + delta)).toFixed(2)), "avg-vs-marginal"]], dec),
      fact("הנטייה השולית לחסוך", mps, [[mpc, "consume-vs-save"], [aps1, "avg-vs-marginal"]], dec),
      fact("ברמת ההכנסה הראשונה הנטייה הממוצעת לצרוך", apc1 / 100, [[mpc, "avg-vs-marginal"], [Number((apc1 / 100 + 0.1).toFixed(2)), "calc"], [aps1, "consume-vs-save"]], dec),
      fact("ברמת ההכנסה הראשונה הנטייה הממוצעת לחסוך", aps1, [[-aps1, "sign"], [mps, "avg-vs-marginal"], [Number((aps1 + 0.1).toFixed(2)), "calc"]], dec),
      fact("החיסכון גדל ב", ds, [[dc, "consume-vs-save"], [-ds, "sign"], [delta, "calc"]]),
      words("הנטייה הממוצעת לצרוך ירדה", [["הנטייה הממוצעת לצרוך עלתה", "arrows"], ["הנטייה הממוצעת לחסוך ירדה", "arrows"]]),
    ];
    return question(
      {
        id: "l2-two-levels",
        lessonId: L2,
        topic: "נטיות ממוצעות ושוליות",
        prompt: `כאשר ההכנסה הפנויה של משפחה הייתה ${money(yd1)} ש"ח, הצריכה הפרטית שלה עמדה על ${money(c1)} ש"ח. כאשר ההכנסה הפנויה עלתה ל־${money(yd1 + delta)} ש"ח, הצריכה עלתה ל־${money(c1 + dc)} ש"ח. ${ASK}`,
        explanation: `APC = C / Yd = ${money(c1)} / ${money(yd1)} = ${dec(apc1 / 100)}, ו-APS = ${dec(aps1)} (החיסכון ${money(sp1)}). ΔYd = ${money(delta)}, ΔC = ${money(dc)}, ΔSp = ${money(ds)}. MPC = ${dec(mpc)} ו-MPS = ${dec(mps)}. כשההכנסה הפנויה עולה, C, Sp ו-APS עולים, ורק APC יורד.`,
      },
      bookletChoices(r, facts, 2),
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
      fact("הנטייה הממוצעת לצרוך", apc / 100, [[mpc, "avg-vs-marginal"], [aps, "consume-vs-save"], [Number((apc / 100 + 0.1).toFixed(2)), "calc"]], dec),
      fact("הנטייה הממוצעת לחסוך", aps, [[-aps, "sign"], [mps, "avg-vs-marginal"]], dec),
      fact(`עלייה של ${money(step)} בהכנסה תגדיל את הצריכה ב`, dc, [[step - dc, "consume-vs-save"], [Math.round((step * apc) / 100), "avg-vs-marginal"], [step, "calc"]]),
      fact("הנטייה השולית לחסוך", mps, [[mpc, "consume-vs-save"], [aps, "avg-vs-marginal"]], dec),
    ];
    return question(
      {
        id: "l2-mpc-level",
        lessonId: L2,
        topic: "נטייה שולית ברמת הכנסה",
        prompt: `לגבי משפחה ידוע כי הנטייה השולית שלה לצרוך היא ${dec(mpc)}. ברמת הכנסה פנויה של ${money(yd)} ש"ח הצריכה הפרטית שלה היא ${money(c)} ש"ח. ${ASK}`,
        explanation: `Sp = ${money(yd)} − ${money(c)} = ${money(sp)}. APC = ${money(c)} / ${money(yd)} = ${dec(apc / 100)}, APS = ${dec(aps)}. MPS = 1 − ${dec(mpc)} = ${dec(mps)}. תוספת של ${money(step)}: ΔC = ${dec(mpc)} × ${money(step)} = ${money(dc)}, ו-ΔSp = ${money(step - dc)}. הנטייה הממוצעת נוגעת לרמת ההכנסה, השולית לתוספת.`,
      },
      bookletChoices(r, facts, 2),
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
      fact("הנטייה הממוצעת לצרוך", apc, [[b, "avg-vs-marginal"], [aps, "consume-vs-save"], [Number((apc + 0.1).toFixed(2)), "calc"]], dec),
      fact("הנטייה הממוצעת לחסוך", aps, [[mps, "avg-vs-marginal"], [-aps, "sign"]], dec),
      fact("הנטייה השולית לחסוך", mps, [[b, "consume-vs-save"], [aps, "avg-vs-marginal"]], dec),
    ];
    return question(
      {
        id: "l2-linear",
        lessonId: L2,
        topic: "פונקציה ליניארית",
        prompt: `פונקציית הצריכה של משפחה היא C = ${money(a)} + ${dec(b)}Yd. ההכנסה הפנויה של המשפחה היא ${money(yd)} ש"ח. ${ASK}`,
        explanation: `${money(a)} הוא הצריכה בהכנסה 0, ו-${dec(b)} הוא השיפוע, כלומר MPC, ולכן MPS = ${dec(mps)}. C = ${money(a)} + ${dec(b)} × ${money(yd)} = ${money(c)}. Sp = ${money(sp)}. APC = ${dec(apc)}, APS = ${dec(aps)}.`,
      },
      bookletChoices(r, facts, 3),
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
      fact("הנטייה השולית לצרוך", b, [[Number((at(yd1) / yd1).toFixed(2)), "avg-vs-marginal"], [Number((1 - b).toFixed(2)), "consume-vs-save"]], dec),
      fact("הצריכה בהכנסה פנויה 0 היא", a, [[at(yd1) - yd1, "intercept"], [a * 2, "intercept"], [Math.round(at(yd1) - yd1 * (1 - b)), "intercept"]], money, true),
      fact(`בהכנסה פנויה של ${money(yd3)} הצריכה תהיה`, at(yd3), [[at(yd2) + (yd3 - yd2), "avg-vs-marginal"], [(b10 * yd3) / 10, "intercept"], [at(yd3) + a, "intercept"]], money, true),
      fact("החיסכון שווה 0 בהכנסה פנויה של", breakEven, [[a, "break-even"], [Math.round(a / b), "break-even"], [breakEven * 2, "break-even"]], money, true),
    ];
    return question(
      {
        id: "l2-linear-table",
        lessonId: L2,
        topic: "פונקציה ליניארית מטבלה",
        prompt: `פונקציית הצריכה של משפחה ליניארית. בהכנסה פנויה של ${money(yd1)} ש"ח הצריכה היא ${money(at(yd1))} ש"ח, ובהכנסה פנויה של ${money(yd2)} ש"ח הצריכה היא ${money(at(yd2))} ש"ח. ${ASK}`,
        explanation: `MPC = ΔC / ΔYd = ${money(at(yd2) - at(yd1))} / ${money(yd2 - yd1)} = ${dec(b)}. החיתוך: ${money(at(yd1))} − ${dec(b)} × ${money(yd1)} = ${money(a)}, כלומר C = ${money(a)} + ${dec(b)}Yd. ב-${money(yd3)}: C = ${money(at(yd3))}. החיסכון 0 כש-Yd = C: Yd = ${money(a)} / ${dec(1 - b)} = ${money(breakEven)}.`,
      },
      bookletChoices(r, facts, 2),
    );
  });
}

function nextStep(rng: Rng): SessionQuestion {
  const delta = pick([100, 200, 500, 1000], rng);
  const mpc = pick([6, 7, 8, 9], rng) / 10;
  const dc = Math.round(delta * mpc);
  const ds = delta - dc;
  const linear = rng() < 0.5;
  const same = `מתוך ${money(delta)} הש"ח הבאים, ${money(dc)} ילכו לצריכה ו־${money(ds)} לחיסכון.`;
  const less = `מתוך ${money(delta)} הש"ח הבאים, פחות מ־${money(dc)} ילכו לצריכה ויותר מ־${money(ds)} לחיסכון.`;
  const right = linear ? same : less;
  const wrong: [string, SlipId][] = [
    [same, "linear-vs-decreasing"],
    [less, "linear-vs-decreasing"],
    [`מתוך ${money(delta)} הש"ח הבאים, יותר מ־${money(dc)} ילכו לצריכה ופחות מ־${money(ds)} לחיסכון.`, "linear-vs-decreasing"],
    ["הצריכה הפרטית תקטן.", "arrows"],
    ["החיסכון האישי יקטן.", "arrows"],
    [`הנטייה השולית לחסוך תרד מתחת ל־${dec(1 - mpc)}.`, "linear-vs-decreasing"],
  ];
  return question(
    {
      id: "l2-next-step",
      lessonId: L2,
      topic: linear ? "נטייה שולית קבועה" : "נטייה שולית פוחתת",
      prompt: `לאחרונה ההכנסה הפנויה של משפחה עלתה ב־${money(delta)} ש"ח, והצריכה הפרטית שלה עלתה ב־${money(dc)} ש"ח. פונקציית הצריכה של המשפחה ${linear ? "ליניארית" : "בעלת נטייה שולית לצרוך פוחתת"}. ההכנסה הפנויה תעלה שוב ב־${money(delta)} ש"ח. איזו מהטענות הבאות נכונה?`,
      explanation: `MPC כרגע ${dec(mpc)}. ${linear ? `בפונקציה ליניארית MPC קבוע, ולכן כל תוספת של ${money(delta)} מתחלקת שוב ${money(dc)} לצריכה ו-${money(ds)} לחיסכון.` : `כש-MPC פוחת, MPS עולה: מהתוספת הבאה ילכו לצריכה פחות מ-${money(dc)} ולחיסכון יותר מ-${money(ds)}. הצריכה עדיין עולה.`}`,
    },
    singleChoices(rng, right, wrong.filter(([text]) => text !== right)),
  );
}

function transfer(rng: Rng): SessionQuestion {
  const identical = rng() < 0.8;
  const decreasing = rng() < 0.6;
  const toPoor = rng() < 0.6;
  const amount = pick([100, 500, 1000, 2000], rng);
  const constant = pick([6, 7, 8, 9], rng) / 10;
  const rich = pick([3, 4, 5], rng) / 10;
  const poor = pick([7, 8, 9], rng) / 10;
  const net = Math.round(amount * (poor - rich));
  let setup: string;
  let right: string;
  let why: string;
  if (!identical) {
    setup = "לפרטים במשק פונקציות צריכה שונות זו מזו";
    right = "אי אפשר לדעת מה יקרה לסך הצריכה הפרטית.";
    why = "כשהפונקציות לא זהות, אי אפשר לדעת את כיוון השינוי בסך הצריכה.";
  } else if (!decreasing) {
    setup = `לכל הפרטים במשק פונקציית צריכה זהה, עם נטייה שולית קבועה לצרוך של ${dec(constant)}`;
    right = "סך הצריכה הפרטית לא ישתנה.";
    why = `זהה וקבוע: הצד שמאבד מקטין את הצריכה ב-${money(Math.round(amount * constant))}, והצד שמקבל מגדיל אותה באותו סכום. הסך לא זז.`;
  } else {
    setup = `לכל הפרטים במשק פונקציית צריכה זהה, עם נטייה שולית לצרוך פוחתת. ברמות ההכנסה הנוכחיות הנטייה השולית של העשיר היא ${dec(rich)} ושל העני ${dec(poor)}`;
    right = toPoor ? `סך הצריכה הפרטית יעלה ב־${money(net)}.` : `סך הצריכה הפרטית ירד ב־${money(net)}.`;
    why = toPoor
      ? `זהה ופוחת, מעשיר לעני (צמצום אי-שוויון): העשיר מוריד ${money(Math.round(amount * rich))} והעני מוסיף ${money(Math.round(amount * poor))}. הסך עולה ב-${money(net)}.`
      : `זהה ופוחת, מעני לעשיר (גידול באי-שוויון): העני מוריד ${money(Math.round(amount * poor))} והעשיר מוסיף ${money(Math.round(amount * rich))}. הסך יורד ב-${money(net)}.`;
  }
  const wrong: [string, SlipId][] = [
    ["אי אפשר לדעת מה יקרה לסך הצריכה הפרטית.", "transfer-rule"],
    ["סך הצריכה הפרטית לא ישתנה.", "transfer-rule"],
    [`סך הצריכה הפרטית יעלה ב־${money(net)}.`, "transfer-rule"],
    [`סך הצריכה הפרטית ירד ב־${money(net)}.`, "transfer-rule"],
    [`סך הצריכה הפרטית יעלה ב־${money(Math.round(amount * poor))}.`, "calc"],
    [`סך הצריכה הפרטית ירד ב־${money(Math.round(amount * rich))}.`, "calc"],
  ];
  return question(
    {
      id: "l2-transfer",
      lessonId: L2,
      topic: "העברת הכנסות",
      prompt: `${setup}. הממשלה מעבירה ${money(amount)} ש"ח ${toPoor ? "מאדם עשיר לאדם עני" : "מאדם עני לאדם עשיר"}. איזו מהטענות הבאות נכונה?`,
      explanation: `סדר הבדיקה: האם הפונקציות זהות, אחר כך קבועה או פוחתת, ואחר כך כיוון ההעברה. ${why}`,
    },
    singleChoices(rng, right, wrong.filter(([text]) => text !== right)),
  );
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
        prompt: `להלן נתונים על משק פתוח: ${dataLine([
          ["צריכה ציבורית", g],
          ["חיסכון אישי", sp],
          ["חיסכון עסקי", sb],
        ])}, ${bd > 0 ? `גירעון בתקציב הממשלה: ${money(bd)}` : `עודף בתקציב הממשלה: ${money(-bd)}`}, ${dataLine([
          ["הכנסה פנויה", yd],
          ["השקעה נקייה במשק", inv],
        ])}. המסים הישירים (מס הכנסה ומס חברות) לפני תשלומי העברה הסתכמו ב־${money(taxes)}. במשק אין פחת. ${ASK}`,
        explanation: `C = YD − SP = ${money(c)}. TN = G − BD = ${money(tn)}. תשלומי ההעברה = ${money(taxes)} − ${money(tn)} = ${money(tr)}. SG = ${money(sg)}. ההשקעה הנקייה של המשק = ${money(sp)} + ${par(sb)} + ${par(sg)} = ${money(national)}. IM − EX = I − ${money(national)} = ${money(surplus)}: ${tradeText(surplus)}. Y = YD + TN + SB = ${money(y)}.`,
        reports: threeReports({ y, c, g, inv, sp, sb, sg, tn, surplus }, [
          ["C", `C = YD − SP = ${money(yd)} − ${money(sp)} = ${money(c)}.`],
          ["TN", `בתקציב: TN = G − BD = ${money(tn)}. תשלומי ההעברה = ${money(taxes)} − ${money(tn)} = ${money(tr)}.`],
          ["SG", `SG = −BD = ${money(sg)}.`],
          ["TRADE", `ביצירת הון: IM − EX = I − (SP + SB + SG) = ${money(surplus)}: ${tradeText(surplus)}.`],
          ["Y", `Y = YD + TN + SB = ${money(y)}. בדיקה במקורות ושימושים: C + G + I − (IM − EX) = ${money(c + g + inv - surplus)}.`],
        ]),
      },
      bookletChoices(r, facts, 3),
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
      fact("הנטייה השולית לצרוך", mpc, [[Number((c2 / yd2).toFixed(2)), "avg-vs-marginal"], [Number((1 - mpc).toFixed(2)), "consume-vs-save"]], dec),
      words("הנטייה הממוצעת לצרוך עלתה", [["הנטייה הממוצעת לצרוך ירדה", "arrows"], ["הנטייה הממוצעת לצרוך לא השתנתה", "arrows"]]),
      words("הנטייה הממוצעת לחסוך ירדה", [["הנטייה הממוצעת לחסוך עלתה", "arrows"], ["הנטייה הממוצעת לחסוך לא השתנתה", "arrows"]]),
    ];
    return question(
      {
        id: "l2-income-fall",
        lessonId: L2,
        topic: "ירידה בהכנסה",
        prompt: `ההכנסה הפנויה של משפחה ירדה מ־${money(yd1)} ש"ח ל־${money(yd2)} ש"ח, והצריכה הפרטית שלה ירדה מ־${money(c1)} ש"ח ל־${money(c2)} ש"ח. ${ASK}`,
        explanation: `ΔYd = −${money(delta)}, ΔC = −${money(dc)}, ΔSp = −${money(ds)}. MPC = ${dec(mpc)}, כי מינוס חלקי מינוס הוא פלוס. כשההכנסה הפנויה יורדת החצים מתהפכים: C, Sp ו-APS יורדים, ו-APC עולה (מ-${dec(c1 / yd1)} ל-${dec(c2 / yd2)}).`,
      },
      bookletChoices(r, facts, 2),
    );
  });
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
    grossNet,
    netTaxes,
    sourcesAndUses,
  ],
  [L2]: [
    household,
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
