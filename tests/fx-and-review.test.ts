import assert from "node:assert/strict";
import test from "node:test";
import { generateOne, NONE_TEXTS, RV_CLAIMS, rvForced } from "../lib/quiz-generate.ts";
import { mulberry32 } from "../lib/rng.ts";

/* Independent checks: every figure is recomputed from the question's own words. */

const SEEDS = 400;
const num = (text: string) => Number(text.replaceAll(",", "").replace("−", "-").replace(/[()]/g, ""));
const N = "([\\d,]*\\d(?:\\.\\d+)?)";
const get = (text: string, before: string, after = "") => {
  const m = text.match(new RegExp(before + N + after));
  assert.ok(m, `${before} not in ${text}`);
  return num(m[1]);
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.011;

/** Checks every choice: exactly the marked one holds. `judge` returns the truth of each claim it finds. */
function each(id: string, judge: (prompt: string) => (choice: string) => boolean[]) {
  test(`${id}: exactly the marked choice holds`, () => {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const q = generateOne("fx-and-review", id, mulberry32(seed))!;
      const truth = judge(q.prompt);
      q.choices.forEach((choice, i) => {
        if (NONE_TEXTS.includes(choice) || choice.startsWith("לא ניתן לחשב")) return;
        const parts = truth(choice);
        assert.ok(parts.length > 0, `no claim read in: ${choice}`);
        assert.equal(parts.every(Boolean), i === q.answer, `${q.prompt}\n${choice}`);
      });
    }
  });
}

/** Reads "label הוא 123" / "label 123" claims against a table of values. */
function figures(choice: string, table: Record<string, number>) {
  const out: boolean[] = [];
  for (const [label, value] of Object.entries(table)) {
    const m = choice.match(new RegExp(`${label} (?:הוא |היא )?(\\([−-][\\d,.]*\\d\\)|[\\d,]*\\d(?:\\.\\d+)?)`));
    if (m) out.push(near(num(m[1]), value));
  }
  return out;
}
function budgetAndTrade(choice: string, sg: number | null, surplus: number) {
  const out: boolean[] = [];
  const b = choice.match(new RegExp(`תקציב הממשלה ב(עודף|גירעון) של ${N}`));
  if (b && sg !== null) out.push(near(sg, (b[1] === "עודף" ? 1 : -1) * num(b[2])));
  if (choice.includes("תקציב הממשלה מאוזן") && sg !== null) out.push(near(sg, 0));
  const t = choice.match(new RegExp(`עודף ה(יבוא|יצוא) ${N}`));
  if (t) out.push(near(surplus, (t[1] === "יבוא" ? 1 : -1) * num(t[2])));
  return out;
}

each("l7-open-value-added", (p) => {
  const [a, b] = p.split(/ענף ה[^.]*? מכר לצרכנים/).slice(1);
  const [cA, toB, exA] = [get(a, "פרטיים ב־"), get(a, "לענף ה[^\\d]*ב־"), get(a, "וייצא ב־")];
  const [cB, gB, exB] = [get(b, "פרטיים ב־"), get(b, "לממשלה ב־"), get(b, "וייצא ב־")];
  const inv = get(b, "בסך ", ", והוא");
  const im = get(b, "מיובאים בסך ");
  const y = cA + toB + exA + (cB + gB + exB + inv - toB - im);
  const s = inv + exA + exB - im;
  assert.equal(y, cA + cB + gB + inv + exA + exB - im);
  return (c) => [...figures(c, { "התוצר הלאומי הנקי": y, "הצריכה הפרטית": cA + cB, "ההשקעה הנקייה במשק": inv, "ההשקעה הנקייה של המשק": s, "החיסכון של המשק": s }), ...budgetAndTrade(c, null, im - exA - exB)];
});

each("l7-gross-reports", (p) => {
  const g = (label: string) => get(p, `${label}: `);
  const y = g("תוצר לאומי גולמי") - g("פחת");
  const [c, gov, ex, im] = [g("צריכה פרטית"), g("צריכה ציבורית"), g("יצוא סחורות ושירותים"), g("יבוא סחורות ושירותים")];
  const tn = g("מס הכנסה") - g("תשלומי העברה");
  const inv = y + im - ex - c - gov;
  const national = y - c - gov;
  return (choice) => [
    ...figures(choice, { "התוצר הלאומי הנקי": y, "ההשקעה הנקייה במשק": inv, "ההשקעה הגולמית במשק": inv + g("פחת"), "ההשקעה הנקייה של המשק": national, "החיסכון של המשק": national, "החיסכון האישי": y - tn - c }),
    ...budgetAndTrade(choice, tn - gov, im - ex),
  ];
});

each("l7-open-model", (p) => {
  const line = (name: string) => {
    const parts = p.match(new RegExp(` ${name} = (.*?)(?:, |\\. )`))![1].split(" + ");
    const sum = (list: string[]) => list.reduce((s, x) => s + num(x.replace("Y", "")), 0);
    return [sum(parts.filter((x) => !x.endsWith("Y"))), sum(parts.filter((x) => x.endsWith("Y")))];
  };
  const [a, mpc] = [get(p, "C = "), get(p, "C = [\\d,]+ \\+ ", "Yd")];
  const [i0, mpi] = line("I");
  const [im0, mpm] = line("IM");
  const [g] = line("G");
  const [ex] = line("X");
  const t = get(p, "T = ", "Y");
  // Solved by repeated substitution, not by the multiplier formula.
  let y = 0;
  for (let i = 0; i < 4000; i += 1) y = a + mpc * (y - t * y) + i0 + mpi * y + g + ex - im0 - mpm * y;
  const yf = get(p, "תעסוקה מלאה הוא ");
  const c = a + mpc * (1 - t) * y;
  const inv = i0 + mpi * y;
  const surplus = im0 + mpm * y - ex;
  const gap = (yf - y) * (1 - mpc * (1 - t) - mpi + mpm);
  return (choice) => [
    ...figures(choice, { "ההשקעה הנקייה במשק": inv, "ההשקעה הנקייה של המשק": inv - surplus, "הצריכה הפרטית": c, "החיסכון האישי": y - t * y - c, "הפער הדפלציוני": gap }),
    ...budgetAndTrade(choice, t * y - g, surplus),
    ...(/באבטלה/.test(choice) ? [y < yf] : []),
    ...(/בתעסוקה מלאה/.test(choice) ? [near(y, yf)] : []),
    ...(/פער אינפלציוני/.test(choice) ? [y > yf] : []),
  ];
});

/** Runs the multiplier round by round. */
function rounds(first: number, slopeC: number, mpi: number, mpm: number) {
  let dy = 0;
  let add = first;
  for (let i = 0; i < 4000; i += 1) {
    dy += add;
    add *= slopeC + mpi - mpm;
  }
  return dy;
}

each("l7-balanced-gap", (p) => {
  const gap = get(p, "דפלציוני בגובה ");
  const mpc = get(p, "הפנויה שווה ");
  const x = get(p, "הציבורית בסך ");
  const og = rounds(gap, mpc, 0, 0);
  const dy = rounds(x - mpc * x, mpc, 0, 0);
  const dc = mpc * (dy - x);
  assert.ok(dy < og && near(dc, 0));
  return (c) => {
    const rise = c.match(new RegExp(`תעלה ב־${N}`));
    const cut = c.match(new RegExp(`הדפלציוני יקטן ב־${N}`));
    if (rise) return [near(num(rise[1]), dy)];
    if (cut) return [near(num(cut[1]), gap - (og - dy) * (1 - mpc))];
    return [false]; // inflation, a fall, no change or full employment: none can happen here
  };
});

each("l7-policies", (p) => {
  const mpc = 1 - get(p, "לחסוך מתוך ההכנסה הפנויה היא ");
  const t = get(p, "מס בשיעור ", "%") / 100;
  const [mpi, mpm, og] = [get(p, "להשקיע היא "), get(p, "לייבא היא "), get(p, "פער התוצר הוא ")];
  const run = (first: number) => rounds(first, mpc * (1 - t), mpi, mpm);
  return (c) => {
    const inv = c.match(new RegExp(`את ההשקעות ב־${N}.*ההשקעה ב־${N} .*תגדל ב־${N}`));
    if (inv) {
      const [u, i, dc] = inv.slice(1).map(num);
      const dy = run(u);
      return [near(i, u + mpi * dy), near(dc, mpc * (1 - t) * dy)];
    }
    const full = c.match(new RegExp(`הציבורית ב־${N}(?: במימון אג"ח| ולהטיל מס קבוע בסך ${N})`));
    if (c.startsWith("כדי") && full) return [near(run(num(full[1]) - mpc * num(full[2] ?? "0")), og)];
    const x = get(c, "הציבורית ב־");
    const dy = run(x - mpc * x);
    const dc = mpc * (dy - x - t * dy);
    const out: boolean[] = [];
    const y = c.match(new RegExp(`התוצר הלאומי ב־${N}`));
    if (y) out.push(near(num(y[1]), dy));
    const cc = c.match(new RegExp(`הפרטית (תגדל|תקטן) ב־${N}`));
    if (cc) out.push(near((cc[1] === "תגדל" ? 1 : -1) * num(cc[2]), dc));
    if (c.includes("הפרטית לא תשתנה")) out.push(near(dc, 0));
    if (c.includes("מאוזן")) out.push(near(t * dy, 0));
    const s = c.match(new RegExp(`עודף של ${N}`));
    if (s) out.push(near(num(s[1]), t * dy));
    return out;
  };
});

each("l7-proposals", (p) => {
  const [mpc, mpi, og] = [get(p, "ההכנסה הפנויה היא "), get(p, "התוצר הלאומי היא "), get(p, "פער התוצר הוא ")];
  const solve = (i: number) => {
    const gap = og * (1 - mpc - i);
    const y1 = rounds(gap, mpc, i, 0);
    const y2 = rounds(mpc * gap, mpc, i, 0);
    return { y1, y2, c1: mpc * y1, c2: mpc * (y2 + gap) };
  };
  const now = solve(mpi);
  const without = solve(0);
  return (c) => {
    if (c.startsWith("אילו")) return [c.includes("אותה עלייה") ? near(without.c1, without.c2) : near(without.y2, og)];
    const y = c.match(new RegExp(`התוצר הלאומי ב־${N}`));
    if (y) return [near(num(y[1]), now.y2), now.y2 < og];
    if (c.includes("גם בתוצר")) return [now.y1 > now.y2, now.c1 > now.c2];
    if (c.includes("ואילו הצעה 2")) return [now.y1 > now.y2, now.c2 > now.c1];
    if (c.includes("אותה עלייה")) return [near(now.c1, now.c2)];
    if (c.startsWith("אף אחת")) return [!near(now.y1, og) && !near(now.y2, og)];
    return [near(now.y1, og), near(now.y2, og)];
  };
});

each("l7-bank-target", (p) => {
  const [cash, res, R, target] = [get(p, "מזומן בסך "), get(p, "הבנקים הוא "), get(p, "העו\"ש הוא ", "%") / 100, get(p, "התשלום ל־")];
  return (c) => {
    const ratio = get(c, "הרזרבה ל־", "%") / 100;
    const bonds = get(c, "בסך ") * (c.includes("לקנות") ? 1 : -1);
    return [near(cash + res / ratio, target), near(cash + (res + bonds) / R, target)];
  };
});

test("l7-fx-sterilize: buying dollars is matched by selling the same amount of bonds, and the reverse", () => {
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const q = generateOne("fx-and-review", "l7-fx-sterilize", mulberry32(seed))!;
    const x = get(q.prompt, "בשווי ");
    const buys = q.prompt.includes("רוכש מהציבור דולרים");
    q.choices.forEach((c, i) => {
      const flow = c.startsWith("לא") ? 0 : get(c, "בסך ") * (c.startsWith("למכור") ? -1 : 1);
      assert.equal((buys ? x : -x) + flow === 0, i === q.answer, `${q.prompt}\n${c}`);
    });
  }
});

each("l7-fx-rate", (p) => {
  const up = /העלה את שער|ושער הריבית במשק עלה/.test(p);
  const rows: [RegExp, RegExp, boolean][] = [
    [/תנועות ההון לישראל יגדלו/, /תנועות ההון לישראל יקטנו/, up],
    [/היצע המט"ח יגדל/, /היצע המט"ח יקטן/, up],
    [/שער החליפין יעלה/, /שער החליפין ירד/, !up],
    [/פיחות/, /תיסוף/, !up],
    [/היצוא יגדל/, /היצוא יקטן/, !up],
    [/היבוא יגדל/, /היבוא יקטן/, up],
    [/התוצר הלאומי יעלה/, /התוצר הלאומי ירד/, !up],
  ];
  return (c) => rows.flatMap(([rise, fall, rises]) => [...(rise.test(c) ? [rises] : []), ...(fall.test(c) ? [!rises] : [])]);
});

each("l7-fx-meaning", (p) => {
  const [from, to, usd] = [get(p, "מ-"), get(p, "ל-"), get(p, "במחיר ")];
  const up = to > from;
  const rows: [RegExp, boolean][] = [[/פיחות|נחלש/, up], [/תיסוף|התחזק/, !up], [/היצוא עלתה|היבוא ירדה/, up], [/היצוא ירדה|היבוא עלתה/, !up]];
  return (c) => {
    const m = c.match(new RegExp(`בשקלים (יעלה|ירד) ב־${N}`));
    return [...rows.flatMap(([re, ok]) => (re.test(c) ? [ok] : [])), ...(m ? [near((m[1] === "יעלה" ? 1 : -1) * num(m[2]), usd * (to - from))] : [])];
  };
});

test("l7-signs: the engine agrees with the answers given in class and in the exercise", () => {
  const claim = (text: string) => RV_CLAIMS.find((c) => c.text.includes(text))!.holds;
  const big = (w: { i: number; sp: number; sb: number }) => w.i > w.sp + w.sb;
  // Class question 3: only an export surplus settles the sign of public saving.
  assert.equal(rvForced([big, claim("עודף יצוא")], claim("חיסכון הממשלה היה חיובי")), true);
  assert.equal(rvForced([big, claim("עודף יבוא")], claim("חיסכון הממשלה היה חיובי")), false);
  assert.equal(rvForced([big, claim("עודף יבוא")], claim("חיסכון הממשלה היה שלילי")), false);
  assert.equal(rvForced([big], claim("במשק הייתה חיובית")), false);
  // Exercise question 4: gross investment below depreciation, positive saving, so an export surplus.
  assert.equal(rvForced([(w) => w.i < 0, claim("של המשק היה חיובי")], claim("עודף יצוא")), true);
  assert.equal(rvForced([(w) => w.i < 0], claim("של המשק היה שלילי")), false);
  // Contradictory facts are reported as such.
  assert.equal(rvForced([(w) => w.i > 0, (w) => w.i < 0], claim("עודף יצוא")), null);
});

each("l7-two-sectors", (p) => {
  const [a, b] = [p.slice(0, p.lastIndexOf("הסתכמו")), p.slice(p.lastIndexOf("הסתכמו"))];
  const [salesA, toB] = [get(a, "הסתכמו מכירות [^\\d]*ב־"), get(a, "בערך של ")];
  const [salesB, g] = [get(b, "הסתכמו ב־"), get(b, "בערך של ")];
  const stock = get(b, "במלאי [^\\d]*בערך של ");
  const c = salesA - toB + (salesB - g);
  const y = c + g + stock; // by final uses, not by value added
  return (choice) => figures(choice, { "התוצר הלאומי הנקי של המשק": y, "סך הצריכה הפרטית והצריכה הציבורית": c + g, "סך ההשקעה הנקייה במשק": stock, "החיסכון של המשק": y - c - g });
});

each("l7-two-taxes", (p) => {
  const t = get(p, "בשיעור של ", "%") / 100;
  const mpc = 1 - get(p, "לחסוך היא ");
  const mpi = get(p, "להשקיע היא ");
  const x = get(p, "הוצאותיה ב־");
  const dy = rounds(x - mpc * x, mpc * (1 - t), mpi, 0);
  const deficit = x - (x + t * dy);
  return (c) => {
    if (c.startsWith("לא יהיה")) return [near(deficit, 0)];
    const m = c.match(new RegExp(`(יגדל|יקטן) ב־${N}`))!;
    return [near((m[1] === "יגדל" ? 1 : -1) * num(m[2]), c.startsWith("הגירעון") ? deficit : dy)];
  };
});

each("l7-counter", (p) => {
  const R = get(p, "עו\"ש הוא ");
  const x = p.includes("למשוך") ? -get(p, "למשוך ") : get(p, "להפקיד ");
  const moved = x / R - x;
  return (c) => [near(moved + ((c.startsWith("לקנות") ? 1 : -1) * get(c, "בסך ")) / R, 0)];
});

test("the class booklet's own numbers give the class answers", () => {
  // Question 9: 200 of spending and fixed tax, t = 0.2, MPS = 0.2, MPI = 0.2: output +250, the deficit falls by 50.
  const dy = rounds(200 - 0.8 * 200, 0.8 * 0.8, 0.2, 0);
  assert.ok(near(dy, 250) && near(0.2 * dy, 50));
});

test("l7-spending-state and l7-money-state: five different claims, and the true one fits the results table", () => {
  const right = /^(במידה ובמצב המוצא היה המשק בשיווי משקל בתעסוקה מלאה, תתרחש עלייה|במידה ובמצב המוצא היה המשק בשיווי משקל באבטלה, הצריכה הפרטית תגדל|בין אם|גם אם)|ירידה בשער הריבית רק אם המשק היה באבטלה|עליית מחירים רק אם המשק היה בתעסוקה מלאה|בכל מצב מוצא\.$/;
  for (const id of ["l7-spending-state", "l7-money-state"]) {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const q = generateOne("fx-and-review", id, mulberry32(seed))!;
      assert.equal(new Set(q.choices).size, 5);
      const none = NONE_TEXTS.includes(q.choices[q.answer]);
      q.choices.forEach((c, i) => {
        if (!NONE_TEXTS.includes(c)) assert.equal(right.test(c), !none && i === q.answer, c);
      });
    }
  }
});
