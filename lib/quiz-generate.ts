import { mulberry32, pick, type Rng } from "./rng.ts";

function child(rng: Rng): Rng {
  return mulberry32(Math.floor(rng() * 0x7fffffff));
}
import type { SessionQuestion } from "./quiz-session.ts";

type Draft = {
  id: string;
  lessonId: string;
  topic: string;
  prompt: string;
  explanation: string;
  correct: string;
  distractors: string[];
};

function money(value: number) {
  const formatted = new Intl.NumberFormat("en-US").format(Math.abs(value));
  return value < 0 ? `−${formatted}` : formatted;
}

function decimal(tenths: number) {
  const negative = tenths < 0;
  const abs = Math.abs(tenths);
  const text = `${Math.floor(abs / 10)}.${abs % 10}`;
  return negative ? `−${text}` : text;
}

function fallbackChoices(correct: string) {
  const match = correct.match(/^[−-]?\d[\d,]*(?:\.\d+)?$/);
  if (!match) return [`לא ${correct}`, `במקום: ${correct}`, `${correct} אינו נכון`];
  const value = Number(correct.replaceAll(",", "").replaceAll("−", "-"));
  return [money(value + 100), money(value - 100), money(value + 250), money(value * 2)];
}

function draft(question: Draft): SessionQuestion {
  const distractors: string[] = [];
  for (const choice of [...question.distractors, ...fallbackChoices(question.correct)]) {
    if (choice !== question.correct && !distractors.includes(choice)) distractors.push(choice);
    if (distractors.length === 3) break;
  }
  if (distractors.length < 3) throw new Error(`${question.id} needs 3 distractors`);
  return {
    id: question.id,
    lessonId: question.lessonId,
    topic: question.topic,
    prompt: question.prompt,
    explanation: question.explanation,
    calc: true,
    choices: [question.correct, ...distractors.slice(0, 3)],
    answer: 0,
  };
}

function valueAdded(rng: Rng): SessionQuestion {
  const sales = pick([2000, 3500, 4000, 5500, 7000, 8000], rng);
  const inventory = pick([0, 200, 500, 800, 1000], rng);
  const purchases = pick([0, 300, 600, 900, 1200, 1500], rng);
  const value = sales + inventory - purchases;
  return draft({
    id: "l1-gen-va",
    lessonId: "national-accounts",
    topic: "ערך מוסף",
    prompt: `לפירמה מכירות ${money(sales)}, גידול במלאי ${money(inventory)} ורכישות ${money(purchases)}. מהו הערך המוסף?`,
    correct: money(value),
    distractors: [
      money(sales - inventory - purchases),
      money(sales + inventory + purchases),
      money(sales - purchases),
      money(sales + inventory),
    ],
    explanation: `ערך מוסף = מכירות + גידול במלאי − רכישות = ${money(sales)} + ${money(inventory)} − ${money(purchases)} = ${money(value)}.`,
  });
}

function usesIdentity(rng: Rng): SessionQuestion {
  const product = pick([1800, 2400, 3000, 4200, 5000], rng);
  const consumption = pick([700, 900, 1100, 1400], rng);
  const government = pick([200, 300, 400, 600], rng);
  const imports = pick([100, 200, 300, 500], rng);
  const exports = pick([0, 100, 200, 250], rng);
  const investment = product + imports - consumption - government - exports;
  if (investment <= 0) return usesIdentity(child(rng));
  return draft({
    id: "l1-gen-uses",
    lessonId: "national-accounts",
    topic: "מקורות ושימושים",
    prompt: `במשק פתוח Y = ${money(product)}, C = ${money(consumption)}, G = ${money(government)}, IM = ${money(imports)}, EX = ${money(exports)}. מהי ההשקעה במשק?`,
    correct: money(investment),
    distractors: [
      money(product - consumption - government),
      money(product + exports - consumption - government - imports),
      money(product + imports - consumption - government),
      money(investment + exports),
    ],
    explanation: `Y + IM = C + G + I + EX, ולכן I = ${money(product)} + ${money(imports)} − ${money(consumption)} − ${money(government)} − ${money(exports)} = ${money(investment)}.`,
  });
}

function budget(rng: Rng): SessionQuestion {
  const government = pick([400, 500, 700, 900, 1200], rng);
  const taxes = pick([150, 250, 300, 450, 600], rng);
  if (taxes === government) return budget(rng);
  const deficit = government - taxes;
  const saving = taxes - government;
  return draft({
    id: "l1-gen-budget",
    lessonId: "national-accounts",
    topic: "תקציב",
    prompt: `G = ${money(government)} ו-TN = ${money(taxes)}. מהם הגירעון התקציבי והחיסכון הציבורי?`,
    correct: `BD = ${money(deficit)}, SG = ${money(saving)}`,
    distractors: [
      `BD = ${money(saving)}, SG = ${money(deficit)}`,
      `BD = ${money(deficit)}, SG = ${money(deficit)}`,
      `BD = ${money(government + taxes)}, SG = 0`,
      `BD = ${money(taxes)}, SG = ${money(government)}`,
    ],
    explanation: `TN + BD = G, לכן BD = ${money(government)} − ${money(taxes)} = ${money(deficit)}. SG = −BD = ${money(saving)}. גירעון חיובי נרשם כמספר חיובי.`,
  });
}

function disposable(rng: Rng): SessionQuestion {
  const product = pick([2000, 3000, 4500, 6000, 8000], rng);
  const taxes = pick([200, 400, 600, 900], rng);
  const business = pick([0, 0, 0, 100, 200], rng);
  const consumption = pick([1200, 1800, 2500, 3200], rng);
  const income = product - taxes - business;
  const personal = income - consumption;
  if (income <= 0) return disposable(rng);
  return draft({
    id: "l1-gen-yd",
    lessonId: "national-accounts",
    topic: "הכנסה פנויה",
    prompt: `Y = ${money(product)}, TN = ${money(taxes)}, SB = ${money(business)} ו-C = ${money(consumption)}. מהם YD ו-SP?`,
    correct: `YD = ${money(income)}, SP = ${money(personal)}`,
    distractors: [
      `YD = ${money(product - taxes)}, SP = ${money(product - taxes - consumption)}`,
      `YD = ${money(income)}, SP = ${money(consumption)}`,
      `YD = ${money(product)}, SP = ${money(personal)}`,
      `YD = ${money(income + business)}, SP = ${money(personal + business)}`,
    ],
    explanation: `YD = Y − TN − SB = ${money(product)} − ${money(taxes)} − ${money(business)} = ${money(income)}. אחר כך SP = YD − C = ${money(income)} − ${money(consumption)} = ${money(personal)}.`,
  });
}

function twoFirms(rng: Rng): SessionQuestion {
  const salesA = pick([3000, 4000, 6000, 7500], rng);
  const inventoryA = pick([0, 200, 500], rng);
  const salesB = pick([2500, 4000, 5000, 6500], rng);
  const inventoryB = pick([200, 500, 1000], rng);
  const purchasesB = pick([800, 1200, 1500, 2000], rng);
  const wages = pick([0, 500, 1000, 2000], rng);
  const governmentPurchases = wages === 0 ? 0 : pick([0, 400, 800, 1000], rng);
  const valueA = salesA + inventoryA;
  const valueB = salesB + inventoryB - purchasesB;
  const product = valueA + valueB + wages;
  const investment = inventoryA + inventoryB;
  const government = wages + governmentPurchases;
  const consumption = salesA + salesB - purchasesB - governmentPurchases;
  if (valueB <= 0 || consumption <= 0) return twoFirms(child(rng));
  if (consumption + government + investment !== product) throw new Error("two-firm identity broke");
  return draft({
    id: "l1-gen-firms",
    lessonId: "national-accounts",
    topic: "ערכים מוספים",
    prompt: `פירמה א': מכירות ${money(salesA)}, מלאי +${money(inventoryA)}, בלי רכישות. פירמה ב': מכירות ${money(salesB)}, מלאי +${money(inventoryB)}, רכישות ${money(purchasesB)}. שכר הממשלה ${money(wages)} ורכישות הממשלה ${money(governmentPurchases)}. מהו Y?`,
    correct: money(product),
    distractors: [
      money(valueA + valueB),
      money(product + governmentPurchases),
      money(salesA + salesB + wages),
      money(product - inventoryB),
    ],
    explanation: `ערך מוסף א' = ${money(valueA)}, ערך מוסף ב' = ${money(valueB)}. לתוצר מוסיפים רק את שכר הממשלה: Y = ${money(valueA)} + ${money(valueB)} + ${money(wages)} = ${money(product)}. הרכישות של הממשלה נכנסות ל-G, לא ל-Y.`,
  });
}

function depreciation(rng: Rng): SessionQuestion {
  const grossProduct = pick([1000, 1500, 2000, 2800], rng);
  const grossInvestment = pick([200, 300, 400, 600], rng);
  const wear = pick([40, 50, 80, 100], rng);
  const netProduct = grossProduct - wear;
  const netInvestment = grossInvestment - wear;
  return draft({
    id: "l1-gen-net",
    lessonId: "national-accounts",
    topic: "גולמי ונקי",
    prompt: `תוצר גולמי ${money(grossProduct)}, השקעה גולמית ${money(grossInvestment)} ופחת ${money(wear)}. מהם התוצר הנקי וההשקעה הנקייה?`,
    correct: `Y = ${money(netProduct)}, I = ${money(netInvestment)}`,
    distractors: [
      `Y = ${money(netProduct)}, I = ${money(grossInvestment)}`,
      `Y = ${money(grossProduct)}, I = ${money(netInvestment)}`,
      `Y = ${money(grossProduct - wear)}, I = ${money(grossInvestment + wear)}`,
      `Y = ${money(netProduct - wear)}, I = ${money(netInvestment - wear)}`,
    ],
    explanation: `אותו פחת יורד גם מ-Y וגם מ-I: ${money(grossProduct)} − ${money(wear)} = ${money(netProduct)}, ו-${money(grossInvestment)} − ${money(wear)} = ${money(netInvestment)}.`,
  });
}

function disposableIncome(rng: Rng): SessionQuestion {
  const product = pick([8000, 10000, 12000, 15000, 18000], rng);
  const taxes = pick([1000, 1500, 2000, 3000], rng);
  const business = pick([0, 0, 0, 400, 800], rng);
  const income = product - taxes - business;
  return draft({
    id: "l2-gen-yd",
    lessonId: "consumption",
    topic: "הכנסה פנויה",
    prompt: `Y = ${money(product)}, TN = ${money(taxes)} ו-SB = ${money(business)}. מהי ההכנסה הפנויה?`,
    correct: money(income),
    distractors: [
      money(product - taxes),
      money(product - business),
      money(product + taxes - business),
      money(taxes + business),
    ],
    explanation: `Yd = Y − TN − SB = ${money(product)} − ${money(taxes)} − ${money(business)} = ${money(income)}. כשלא נאמר אחרת SB = 0, אבל כאן SB נתון.`,
  });
}

function averagePropensities(rng: Rng): SessionQuestion {
  const income = pick([2000, 4000, 5000, 8000, 10000], rng);
  const tenths = pick([6, 8, 9, 12, 14], rng);
  const consumption = (income * tenths) / 10;
  const saving = income - consumption;
  return draft({
    id: "l2-gen-apc",
    lessonId: "consumption",
    topic: "נטיות ממוצעות",
    prompt: `ההכנסה הפנויה ${money(income)} והצריכה ${money(consumption)}. מהם SP, APC ו-APS?`,
    correct: `SP = ${money(saving)}, APC = ${decimal(tenths)}, APS = ${decimal(10 - tenths)}`,
    distractors: [
      `SP = ${money(saving)}, APC = ${decimal(10 - tenths)}, APS = ${decimal(tenths)}`,
      `SP = ${money(consumption)}, APC = ${decimal(tenths)}, APS = ${decimal(tenths)}`,
      `SP = ${money(-saving)}, APC = ${decimal(tenths)}, APS = ${decimal(tenths - 10)}`,
      `SP = ${money(saving)}, APC = ${decimal(tenths + 2)}, APS = ${decimal(8 - tenths)}`,
    ],
    explanation: `SP = Yd − C = ${money(saving)}. APC = C / Yd = ${decimal(tenths)}, ו-APS = SP / Yd = ${decimal(10 - tenths)}. הסכום הוא 1. APC יכולה להיות גדולה מ-1, ו-APS יכולה להיות שלילית.`,
  });
}

function marginalPropensities(rng: Rng): SessionQuestion {
  const firstIncome = pick([2000, 3000, 4000, 5000], rng);
  const firstConsumption = pick([1500, 2200, 2800, 3600], rng);
  const delta = pick([500, 1000, 1500, 2000], rng);
  const marginalTenths = pick([5, 6, 7, 8], rng);
  const deltaConsumption = (delta * marginalTenths) / 10;
  const secondIncome = firstIncome + delta;
  const secondConsumption = firstConsumption + deltaConsumption;
  return draft({
    id: "l2-gen-mpc",
    lessonId: "consumption",
    topic: "נטיות שוליות",
    prompt: `בהכנסה פנויה ${money(firstIncome)} הצריכה ${money(firstConsumption)}, ובהכנסה ${money(secondIncome)} הצריכה ${money(secondConsumption)}. מהם MPC ו-MPS?`,
    correct: `MPC = ${decimal(marginalTenths)}, MPS = ${decimal(10 - marginalTenths)}`,
    distractors: [
      `MPC = ${decimal(10 - marginalTenths)}, MPS = ${decimal(marginalTenths)}`,
      `MPC = ${decimal(marginalTenths)}, MPS = ${decimal(marginalTenths)}`,
      `MPC = ${decimal(marginalTenths + 1)}, MPS = ${decimal(9 - marginalTenths)}`,
      `MPC = 1.0, MPS = 0.0`,
    ],
    explanation: `ΔYd = ${money(delta)} ו-ΔC = ${money(deltaConsumption)}. MPC = ΔC / ΔYd = ${decimal(marginalTenths)}, ו-MPS = 1 − MPC = ${decimal(10 - marginalTenths)}. שתיהן בין 0 ל-1.`,
  });
}

function linearConsumption(rng: Rng): SessionQuestion {
  const autonomous = pick([100, 200, 400, 800, 2400], rng);
  const slope = pick([6, 7, 8], rng);
  const income = pick([1000, 2000, 3000, 4000, 5000], rng);
  const consumption = autonomous + (slope * income) / 10;
  const saving = income - consumption;
  return draft({
    id: "l2-gen-linear",
    lessonId: "consumption",
    topic: "פונקציה ליניארית",
    prompt: `C = ${money(autonomous)} + ${decimal(slope)}Yd. בהכנסה פנויה ${money(income)}, מהם C, SP ו-MPS?`,
    correct: `C = ${money(consumption)}, SP = ${money(saving)}, MPS = ${decimal(10 - slope)}`,
    distractors: [
      `C = ${money(consumption)}, SP = ${money(saving)}, MPS = ${decimal(slope)}`,
      `C = ${money((slope * income) / 10)}, SP = ${money(income - (slope * income) / 10)}, MPS = ${decimal(10 - slope)}`,
      `C = ${money(autonomous + income)}, SP = ${money(-autonomous)}, MPS = ${decimal(10 - slope)}`,
      `C = ${money(consumption + autonomous)}, SP = ${money(saving - autonomous)}, MPS = ${decimal(slope)}`,
    ],
    explanation: `C = ${money(autonomous)} + ${decimal(slope)} × ${money(income)} = ${money(consumption)}. SP = Yd − C = ${money(saving)}. השיפוע הוא MPC, ולכן MPS = ${decimal(10 - slope)}.`,
  });
}

function nextSlice(rng: Rng): SessionQuestion {
  const marginalTenths = pick([5, 6, 7, 8], rng);
  const step = pick([100, 200, 500, 1000], rng);
  const toConsumption = (step * marginalTenths) / 10;
  const toSaving = step - toConsumption;
  return draft({
    id: "l2-gen-slice",
    lessonId: "consumption",
    topic: "חלוקת תוספת",
    prompt: `MPC קבוע ושווה ${decimal(marginalTenths)}. ההכנסה הפנויה עולה ב־${money(step)}. כמה מתוספת ההכנסה הולך לצריכה וכמה לחיסכון?`,
    correct: `צריכה ${money(toConsumption)}, חיסכון ${money(toSaving)}`,
    distractors: [
      `צריכה ${money(toSaving)}, חיסכון ${money(toConsumption)}`,
      `צריכה ${money(step)}, חיסכון 0`,
      `צריכה ${money(toConsumption + step / 10)}, חיסכון ${money(toSaving - step / 10)}`,
      `צריכה ${money(toConsumption)}, חיסכון ${money(toConsumption)}`,
    ],
    explanation: `בפונקציה ליניארית אותה חלוקה חוזרת: ${decimal(marginalTenths)} × ${money(step)} = ${money(toConsumption)} לצריכה, והשאר ${money(toSaving)} לחיסכון. MPS = ${decimal(10 - marginalTenths)}.`,
  });
}

function negativeSaving(rng: Rng): SessionQuestion {
  const income = pick([3000, 4000, 5000, 6000], rng);
  const extraTenths = pick([2, 4, 5], rng);
  const consumption = income + (income * extraTenths) / 10;
  const saving = income - consumption;
  const apcTenths = 10 + extraTenths;
  return draft({
    id: "l2-gen-oversave",
    lessonId: "consumption",
    topic: "חיסכון שלילי",
    prompt: `Yd = ${money(income)} ו-C = ${money(consumption)}. מהם SP ו-APS?`,
    correct: `SP = ${money(saving)}, APS = ${decimal(-extraTenths)}`,
    distractors: [
      `SP = ${money(Math.abs(saving))}, APS = ${decimal(extraTenths)}`,
      `SP = ${money(saving)}, APS = ${decimal(apcTenths)}`,
      `SP = 0, APS = 0`,
      `SP = ${money(saving)}, APS = ${decimal(-apcTenths)}`,
    ],
    explanation: `SP = ${money(income)} − ${money(consumption)} = ${money(saving)}. APS = SP / Yd = ${decimal(-extraTenths)}. APS יכולה להיות שלילית. MPS לא יכולה.`,
  });
}

const lessonOne = [valueAdded, usesIdentity, budget, disposable, twoFirms, depreciation];
const lessonTwo = [disposableIncome, averagePropensities, marginalPropensities, linearConsumption, nextSlice, negativeSaving];

export function generateForLesson(lessonId: string, rng: Rng): SessionQuestion[] {
  const templates = lessonId === "national-accounts" ? lessonOne : lessonId === "consumption" ? lessonTwo : [];
  return templates.map((template) => template(rng));
}

export function generatedLessons() {
  return ["national-accounts", "consumption"] as const;
}
