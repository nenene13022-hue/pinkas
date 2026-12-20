/**
 * The kinds of mistakes a wrong choice is built from. Every false statement in
 * a generated question carries one of these, so a wrong answer can say what
 * went wrong, and the dashboard can show which slips keep coming back.
 */
export const SLIPS = {
  calc: "טעות חישוב באחד הנתונים.",
  "gov-purchases-in-y": "חיברת את רכישות הממשלה לתוצר. בתוצר נכנס רק שכר הממשלה; הרכישות נכנסות ל-G.",
  "forgot-gov-wages": "שכחת את שכר הממשלה. הוא הערך המוסף של הממשלה ונכנס לתוצר.",
  "firm-wages": "הוספת את שכר הפירמות. הוא כבר בתוך הערך המוסף.",
  "forgot-purchases": "לא הפחתת את הרכישות בין הפירמות.",
  "forgot-inventory": "שכחת את הגידול במלאי.",
  "c-gov-purchases": "לא הפחתת את רכישות הממשלה מהצריכה הפרטית.",
  "g-parts": "הצריכה הציבורית היא שכר הממשלה ועוד רכישות הממשלה.",
  "inventory-all": "I הוא הגידול במלאי של כל הפירמות יחד.",
  "purchases-as-i": "רכישות בין פירמות אינן השקעה.",
  "in-vs-of": "בלבלת בין ההשקעה הנקייה במשק (I) להשקעה הנקייה של המשק (SP + SB + SG).",
  "surplus-in-i": "טעות בעודף היבוא: I = SP + SB + SG + (IM − EX).",
  "tn-transfers": "לא הפחתת את תשלומי ההעברה מהמסים.",
  "tn-subsidies": "לא הפחתת את הסובסידיות מהמסים העקיפים.",
  "tn-corp": "שכחת את מס החברות. הוא חלק מהמסים נטו.",
  "budget-sign": "הפכת בין גירעון לעודף. BD חיובי הוא גירעון, SG חיובי הוא עודף.",
  "budget-calc": "טעות בתקציב: G = TN + BD.",
  "surplus-sign": "הפכת בין עודף יבוא לעודף יצוא. עודף יבוא = IM − EX.",
  "yd-formula": "טעות בהכנסה הפנויה: YD = Y − TN − SB, וגם YD = C + SP.",
  "sb-in-yd": "שכחת להפחית את הרווחים שלא חולקו (SB) מההכנסה הפנויה.",
  "income-items": "טעות ברכיבי ההכנסה הלאומית: שכר, רנטות, ריבית, מס חברות, דיבידנד ורווחים שלא חולקו.",
  "y-from-uses": "טעות בתוצר: Y + (IM − EX) = C + G + I.",
  "c-from-uses": "טעות בצריכה הפרטית. מוצאים אותה מהדוח, אחרי שאר הרכיבים.",
  "gross-net": "בלבלת בין גולמי לנקי: נקי = גולמי − פחת, רק ב-Y וב-I.",
  depreciation: "הפחת לא משנה את C ואת G.",
  "c-not-final": "הכנסת לצריכה משהו שאינו שימוש סופי: קרן הלוואה, מניות או מוצר משומש.",
  "interest-c": "ריבית ששולמה היא צריכה פרטית, לא הפחתה מההכנסה.",
  "capital-loss": "הפסד הון מורידים מההכנסה הפנויה, לא מוסיפים.",
  "income-missing": "שכחת אחד ממקורות ההכנסה הפנויה, כמו קצבאות.",
  "avg-vs-marginal": "בלבלת בין נטייה ממוצעת (C / Yd) לנטייה שולית (ΔC / ΔYd).",
  "consume-vs-save": "בלבלת בין צריכה לחיסכון: MPC + MPS = 1, ו-APC + APS = 1.",
  sign: "טעות בסימן: חיסכון ו-APS יכולים להיות שליליים, MPS לא.",
  arrows: "טעות בכיוון החצים: כשההכנסה עולה רק APC יורד, וכשהיא יורדת רק APC עולה.",
  intercept: "טעות בחיתוך: a = C − MPC × Yd.",
  "break-even": "החיסכון 0 כש-C = Yd, כלומר Yd = a / (1 − MPC).",
  "linear-vs-decreasing": "בלבלת בין MPC קבוע לפוחת: בליניארית החלוקה חוזרת, בפוחתת לצריכה הולך פחות.",
  "transfer-rule": "סדר הבדיקה בהעברת הכנסות: האם זהות, אחר כך קבועה או פוחתת, ואז כיוון ההעברה.",
  necessarily: "\"בהכרח\" מתקיים רק כשאחד הנעלמים בסימן הפוך לסכום. אחרת השני יכול להיות כל דבר.",
  "enough-data": "הנתונים מספיקים. כדאי לנסות את שלושת הדוחות לפני שמחליטים שחסר נתון.",
  "plain-statement": "הטענה לא נובעת מהנתונים. כדאי לבדוק אותה מול ההגדרה.",
  "keynes-tax": "לא הכנסת את המס לפונקציית הצריכה: C = a + MPC × (Y − T).",
  "keynes-mpi": "שכחת את ההשקעה התלויה בתוצר: MPE = MPC + MPI, ולא רק MPC.",
  "keynes-induced": "שכחת את הסיבוב השני: הצריכה גדלה גם ב-MPC × ΔY, לא רק בשינוי הראשוני.",
  "keynes-tax-effect": "מס משפיע רק דרך MPC ובכיוון הפוך: השינוי הראשוני הוא −MPC × ΔT.",
  "keynes-balanced": "בתקציב מאוזן, כשההשקעה אינה תלויה בתוצר, התוצר גדל בדיוק בגודל ההוצאה והצריכה לא משתנה.",
  "gap-type": "בלבלת בין פער דפלציוני (Y* נמוך מ-Yf, אבטלה) לפער אינפלציוני (Y* גבוה מ-Yf).",
  "gap-size": "הפער הוא פער התוצר מחולק במכפיל, לא פער התוצר עצמו.",
  "actual-output": "כש-Y* גבוה מ-Yf, התוצר בפועל הוא Yf: אי אפשר לייצר יותר מתעסוקה מלאה, והמחירים עולים.",
  "prop-tax": "שכחת את המס היחסי: החלק שהופך לצריכה הוא MPC × (1 − t), והמסים משתנים ב-t × ΔY.",
  "open-mpm": "שכחת את היבוא: MPE = MPC × (1 − t) + MPI − MPM.",
  "bank-base": "בלבלת בין בסיס הכסף לרזרבות: רזרבות = בסיס הכסף − מזומן בידי הציבור.",
  "bank-loans": "ההלוואות הן העו\"ש פחות הרזרבות, לא העו\"ש כולו.",
  "bank-money": "כמות הכסף = עו\"ש + מזומן בידי הציבור. בסיס הכסף = רזרבות + מזומן בידי הציבור.",
  "bank-ratio": "שינוי ביחס הרזרבה משנה את המכפיל (1 ÷ R), לא את הרזרבות.",
  "bank-direction": "בעירוי חיצוני חיובי הבנק המרכזי קונה אג\"ח והכסף נכנס לרזרבות. בשלילי הוא מוכר, והכסף יוצא.",
  "bank-internal": "בעירוי פנימי הכסף רק עובר בין המזומן לבנק: בסיס הכסף לא משתנה, אבל כמות הכסף כן.",
  "bank-false-pick": "המשפט שבחרת נכון. השאלה ביקשה את המשפט שאינו נכון, ולכן כדאי לחשב כל משפט ולחפש את המספר שלא מסתדר.",
  "bank-offset": "לנטרול מחשבים את השינוי בכמות הכסף ומחלקים במכפיל. כשהשינוי חיצוני בלבד, הנטרול שווה לו בדיוק, בלי מכפיל.",
  "cm-state": "בלבלת בין אבטלה לתעסוקה מלאה: בתעסוקה מלאה התוצר לא יכול לעלות, ובמקומו עולים המחירים.",
  "cm-crowding": "שכחת את ההשפעה החוזרת: \u2066Y↑ → Ld↑ → r↑ → I↓\u2069. באבטלה היא מקזזת רק חלק; בתעסוקה מלאה ההשקעה יורדת בדיוק בגובה התוספת.",
  "cm-money": "כמות הכסף משתנה רק כשהבנק המרכזי פועל. ממשלה שמוכרת אג\"ח או לווה מהציבור לא משנה את m.",
  "cm-c-rate": "הצריכה הפרטית תלויה בהכנסה הפנויה, לא בריבית. היא זזה רק כשהתוצר או המסים משתנים.",
  "cm-i-rate": "ההשקעה תלויה בריבית ובכיוון ההפוך: \u2066r↑ → I↓\u2069, ו-\u2066r↓ → I↑\u2069.",
  "cm-direction": "מרחיבה מעלה את Y*, ומצמצמת מורידה אותו. תשלומי העברה הם מס שלילי, וליחס הרזרבה ולריבית אותו כיוון השפעה.",
  "cm-prices": "המחירים עולים רק כשנוצר פער אינפלציוני, כלומר במדיניות מרחיבה בתעסוקה מלאה. באבטלה P לא משתנה, ובמודל P אף פעם לא יורד.",
  "cm-simple": "זה מה שהיה קורה במודל הפשוט, בלי שוק הכסף. במודל המשולב הריבית עולה וההשקעה יורדת, ולכן התוצר גדל פחות והמשק נשאר באבטלה.",
  "cm-only-if": "\"רק אם\" מתאים רק כשהתוצאה שונה בין אבטלה לתעסוקה מלאה. כשהתוצאה זהה בשני המצבים, נכון לומר \"בכל מקרה\".",
  "cm-model": "זיהוי המודל: אם הביקוש לכסף לא תלוי בתוצר, הריבית קבועה, או C ו-I לא תלויות בריבית, שוק הכסף לא משפיע. מדיניות מוניטרית עובדת רק דרך ההשקעה.",
  "cm-concept": "בשוק הכסף Ld יורדת משמאל לימין וההיצע (m/P) הוא קו אנכי. \u2066Y↑\u2069 מזיז את Ld ימינה, \u2066P↑\u2069 מזיז את m/P שמאלה.",
  "missed-true": "אחת הטענות הייתה נכונה, ולכן \"כל התשובות האחרות שגויות\" לא נכון. כדאי לבדוק כל טענה עד הסוף.",
} as const;

export type SlipId = keyof typeof SLIPS;

export function slipText(id: string | null | undefined) {
  return id && id in SLIPS ? SLIPS[id as SlipId] : null;
}

export const SLIPS_KEY = "pinkas-slips-v1";

export type SlipState = {
  version: 1;
  items: Record<string, { count: number; at: string }>;
};

export function parseSlips(raw: string | null): SlipState {
  try {
    const data = JSON.parse(raw ?? "") as Partial<SlipState>;
    if (data.version === 1 && data.items && typeof data.items === "object") return { version: 1, items: data.items };
  } catch {
    // fall through
  }
  return { version: 1, items: {} };
}

export function addSlip(state: SlipState, id: string, at: string): SlipState {
  const prev = state.items[id];
  return { version: 1, items: { ...state.items, [id]: { count: (prev?.count ?? 0) + 1, at } } };
}

/** Most frequent first; ties go to the most recent. "calc" is too vague to coach on, so it is left out. */
export function topSlips(state: SlipState, limit = 5) {
  return Object.entries(state.items)
    .filter(([id]) => id !== "calc" && id in SLIPS)
    .sort(([, a], [, b]) => b.count - a.count || b.at.localeCompare(a.at))
    .slice(0, limit)
    .map(([id, item]) => ({ id, text: SLIPS[id as SlipId], ...item }));
}

/** Reads, adds and writes one slip. Storage failures are ignored: the slip is a hint, not a record. */
export function recordSlip(id: string | null | undefined) {
  if (!id) return;
  try {
    const next = addSlip(parseSlips(localStorage.getItem(SLIPS_KEY)), id, new Date().toISOString());
    localStorage.setItem(SLIPS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

/** The slip behind a chosen wrong answer. */
export function slipFor(question: { slips?: (string | null)[]; answer: number }, chosen: number | null) {
  if (chosen === null || chosen === question.answer) return null;
  return question.slips?.[chosen] ?? "calc";
}
