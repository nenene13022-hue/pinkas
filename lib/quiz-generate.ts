import { mulberry32, pick, type Rng } from "./rng.ts";
import type { SessionQuestion } from "./quiz-session.ts";

/**
 * Fixed booklet numbers stay in the lesson summary. Practice only receives
 * these templates. Example 7's choice letter differs between the lecture
 * transcript (ג) and the corrected handout key (ב); the template asks for the
 * quantities, not the letter.
 */

type Draft = {
  id: string;
  lessonId: string;
  topic: string;
  prompt: string;
  explanation: string;
  correct: string;
  distractors: string[];
  choiceCount?: number;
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

function child(rng: Rng): Rng {
  return mulberry32(Math.floor(rng() * 0x7fffffff));
}

function attempt<T>(rng: Rng, make: (rng: Rng) => T | null): T {
  let cursor = rng;
  for (let index = 0; index < 40; index += 1) {
    const value = make(cursor);
    if (value) return value;
    cursor = child(cursor);
  }
  throw new Error("could not draw a consistent question");
}

function fallbackChoices(correct: string) {
  const match = correct.match(/^[−-]?\d[\d,]*(?:\.\d+)?$/);
  if (!match) return [`לא ${correct}`, `במקום: ${correct}`, `${correct} אינו נכון`, `ההפך מ: ${correct}`];
  const value = Number(correct.replaceAll(",", "").replaceAll("−", "-"));
  return [money(value + 100), money(value - 100), money(value + 250), money(value * 2), money(value + 50)];
}

let preferredChoices = 4;

function draft(question: Draft): SessionQuestion {
  const need = (question.choiceCount ?? 4) - 1;
  const want = Math.max(need, preferredChoices - 1);
  const numeric = /^[−-]?\d[\d,]*(?:\.\d+)?$/.test(question.correct);
  const distractors: string[] = [];
  for (const choice of question.distractors) {
    if (distractors.length === want) break;
    if (choice !== question.correct && !distractors.includes(choice)) distractors.push(choice);
  }
  for (const choice of fallbackChoices(question.correct)) {
    // Worded filler ("לא …") only makes up the minimum, never the optional fifth choice.
    if (distractors.length >= (numeric ? want : need)) break;
    if (choice !== question.correct && !distractors.includes(choice)) distractors.push(choice);
  }
  if (distractors.length < need) throw new Error(`${question.id} needs ${need} distractors`);
  return {
    id: question.id,
    lessonId: question.lessonId,
    topic: question.topic,
    prompt: question.prompt,
    explanation: question.explanation,
    calc: true,
    choices: [question.correct, ...distractors],
    answer: 0,
  };
}

function hundreds(rng: Rng, values: number[]) {
  return pick(values, rng);
}

function bakery(rng: Rng): SessionQuestion {
  const price = hundreds(rng, [40, 50, 60, 80]);
  const count = 2;
  const sold = pick([1, 2], rng);
  const ingredients = hundreds(rng, [10, 20, 30]);
  const sales = price * sold;
  const inventory = price * (count - sold);
  const value = sales + inventory - ingredients;
  return draft({
    id: "l1-bakery",
    lessonId: "national-accounts",
    topic: "מאפייה",
    prompt: `חומרי גלם ${money(ingredients)}, ו${count} עוגות ב־${money(price)} כל אחת. נמכרו ${sold}. מהו הערך המוסף?`,
    correct: money(value),
    distractors: [
      money(sales - ingredients),
      money(price * count),
      money(sales),
      money(ingredients),
    ],
    explanation: `הייצור שווה ${money(price * count)}. נמכר ${money(sales)} ונכנס למלאי ${money(inventory)}. ערך מוסף = ${money(sales)} + ${money(inventory)} − ${money(ingredients)} = ${money(value)}. זה לא בהכרח הרווח.`,
  });
}

function exampleOne(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const salesA = hundreds(draw, [3000, 4000, 5000, 6000, 8000]);
    const salesB = hundreds(draw, [2500, 4000, 5500, 7000]);
    const purchasesB = hundreds(draw, [500, 1000, 1500, 2000, 2500]);
    const inventoryB = hundreds(draw, [200, 500, 1000, 1500]);
    if (purchasesB >= salesA) return null;
    const valueB = salesB + inventoryB - purchasesB;
    if (valueB <= 0) return null;
    const product = salesA + valueB;
    const consumption = salesA + salesB - purchasesB;
    if (consumption <= 0 || consumption + inventoryB !== product) return null;
    return draft({
      id: "l1-ex1",
      lessonId: "national-accounts",
      topic: "שתי פירמות",
      prompt: `פירמה א' מכרה ${money(salesA)} בלי רכישות ובלי שינוי במלאי. פירמה ב' מכרה ${money(salesB)} אחרי שרכשה ${money(purchasesB)}, והמלאי שלה גדל ב־${money(inventoryB)}. אין ממשלה. מהם Y ו־C?`,
      correct: `Y = ${money(product)} ו־C = ${money(consumption)}`,
      distractors: [
        `Y = ${money(product)} ו־C = ${money(salesA + salesB)}`,
        `Y = ${money(salesA + salesB)} ו־C = ${money(consumption)}`,
        `Y = ${money(product + purchasesB)} ו־C = ${money(consumption)}`,
        `Y = ${money(valueB)} ו־C = ${money(salesB)}`,
      ],
      explanation: `ערך מוסף א' = ${money(salesA)}. ערך מוסף ב' = ${money(salesB)} + ${money(inventoryB)} − ${money(purchasesB)} = ${money(valueB)}. Y = ${money(product)}. C = ${money(salesA + salesB)} − ${money(purchasesB)} = ${money(consumption)}. I = ${money(inventoryB)}.`,
    });
  });
}

function exampleTwo(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const salesA = hundreds(draw, [5000, 6000, 7500, 9000]);
    const inventoryA = hundreds(draw, [0, 200, 500]);
    const salesB = hundreds(draw, [3000, 4000, 5000, 6500]);
    const inventoryB = hundreds(draw, [400, 800, 1500, 2000]);
    const purchasesB = hundreds(draw, [1000, 1500, 2000, 3000]);
    const wages = hundreds(draw, [500, 1000, 2000]);
    const govPurchases = hundreds(draw, [400, 800, 1500, 3000]);
    const valueA = salesA + inventoryA;
    const valueB = salesB + inventoryB - purchasesB;
    if (valueB <= 0 || purchasesB >= salesA) return null;
    const product = valueA + valueB + wages;
    const government = wages + govPurchases;
    const consumption = salesA + salesB - purchasesB - govPurchases;
    const investment = inventoryA + inventoryB;
    if (consumption <= 0 || consumption + government + investment !== product) return null;
    return draft({
      id: "l1-ex2",
      lessonId: "national-accounts",
      topic: "עם ממשלה",
      prompt: `פירמה א': מכירות ${money(salesA)}, מלאי +${money(inventoryA)}, בלי רכישות. פירמה ב': רכשה ${money(purchasesB)}, מכרה ${money(salesB)}, מלאי +${money(inventoryB)}. שכר הממשלה ${money(wages)} ורכישותיה ${money(govPurchases)}. מהם Y ו־G?`,
      correct: `Y = ${money(product)} ו־G = ${money(government)}`,
      distractors: [
        `Y = ${money(valueA + valueB)} ו־G = ${money(government)}`,
        `Y = ${money(product)} ו־G = ${money(wages)}`,
        `Y = ${money(product + govPurchases)} ו־G = ${money(government)}`,
        `Y = ${money(salesA + salesB + wages)} ו־G = ${money(govPurchases)}`,
      ],
      explanation: `ערך מוסף א' = ${money(valueA)}, ב' = ${money(valueB)}. לתוצר מוסיפים רק שכר: Y = ${money(product)}. G = ${money(wages)} + ${money(govPurchases)} = ${money(government)}.`,
    });
  });
}

function cotton(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const produced = hundreds(draw, [2000, 3000, 4000]);
    const sold = hundreds(draw, [1500, 2000, 2500]);
    const salesB = hundreds(draw, [3000, 4000, 5000]);
    const inventoryB = hundreds(draw, [400, 800, 1000]);
    const purchasesB = hundreds(draw, [1000, 1500, 2000]);
    if (sold >= produced || purchasesB >= sold) return null;
    const inventoryA = produced - sold;
    const valueA = produced;
    const valueB = salesB + inventoryB - purchasesB;
    if (valueB <= 0) return null;
    const product = valueA + valueB;
    const consumption = sold + salesB - purchasesB;
    if (consumption <= 0) return null;
    return draft({
      id: "l1-cotton",
      lessonId: "national-accounts",
      topic: "מלאי סמוי",
      prompt: `פירמה א' ייצרה ${money(produced)} ומכרה ${money(sold)}, בלי רכישות. פירמה ב' מכרה ${money(salesB)}, המלאי שלה גדל ב־${money(inventoryB)}, והיא רכשה ${money(purchasesB)}. מהם Y ו־C?`,
      correct: `Y = ${money(product)} ו־C = ${money(consumption)}`,
      distractors: [
        `Y = ${money(sold + salesB)} ו־C = ${money(consumption)}`,
        `Y = ${money(product)} ו־C = ${money(sold + salesB)}`,
        `Y = ${money(product)} ו־C = ${money(consumption + purchasesB)}`,
        `Y = ${money(valueA + salesB)} ו־C = ${money(sold)}`,
      ],
      explanation: `מה שלא נמכר אצל א' הוא גידול במלאי ${money(inventoryA)}. ערך מוסף א' = ${money(valueA)}, ב' = ${money(valueB)}. Y = ${money(product)}. C = ${money(sold + salesB)} − ${money(purchasesB)} = ${money(consumption)}.`,
    });
  });
}

function boardInvestment(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const product = hundreds(draw, [2000, 3000, 4000, 5000]);
    const consumption = hundreds(draw, [800, 1000, 1400, 1800]);
    const government = hundreds(draw, [200, 400, 600, 800]);
    const imports = hundreds(draw, [100, 200, 300, 500]);
    const exports = hundreds(draw, [0, 100, 200]);
    const investment = product + imports - consumption - government - exports;
    if (investment <= 0) return null;
    return draft({
      id: "l1-board-i",
      lessonId: "national-accounts",
      topic: "מקורות ושימושים",
      prompt: `Y = ${money(product)}, C = ${money(consumption)}, G = ${money(government)}, IM = ${money(imports)}, EX = ${money(exports)}. מהו I?`,
      correct: money(investment),
      distractors: [
        money(product - consumption - government),
        money(product + exports - consumption - government - imports),
        money(investment + exports),
        money(imports - exports),
      ],
      explanation: `Y + IM = C + G + I + EX. I = ${money(product)} + ${money(imports)} − ${money(consumption)} − ${money(government)} − ${money(exports)} = ${money(investment)}. עודף היבוא הוא ${money(imports - exports)}.`,
    });
  });
}

function budget(rng: Rng): SessionQuestion {
  const government = hundreds(rng, [400, 500, 700, 900, 1200]);
  const taxes = hundreds(rng, [150, 250, 300, 450, 800]);
  if (taxes === government) return budget(child(rng));
  const deficit = government - taxes;
  const saving = -deficit;
  return draft({
    id: "l1-budget",
    lessonId: "national-accounts",
    topic: "תקציב",
    prompt: `G = ${money(government)} ו־TN = ${money(taxes)}. מהם BD ו־SG?`,
    correct: `BD = ${money(deficit)} ו־SG = ${money(saving)}`,
    distractors: [
      `BD = ${money(saving)} ו־SG = ${money(deficit)}`,
      `BD = ${money(deficit)} ו־SG = ${money(deficit)}`,
      `BD = ${money(government + taxes)} ו־SG = 0`,
      `BD = ${money(Math.abs(deficit))} ו־SG = ${money(Math.abs(deficit))}`,
    ],
    explanation: `G = TN + BD, לכן BD = ${money(government)} − ${money(taxes)} = ${money(deficit)}. SG = −BD = ${money(saving)}. ${deficit > 0 ? "BD חיובי הוא גירעון." : "BD שלילי הוא עודף."}`,
  });
}

function netTaxes(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const income = hundreds(draw, [200, 400, 600, 700, 900]);
    const corporate = hundreds(draw, [100, 200, 300, 500]);
    const transfers = hundreds(draw, [50, 100, 150, 200, 250]);
    const net = income + corporate - transfers;
    if (net <= 0) return null;
    return draft({
      id: "l1-tn",
      lessonId: "national-accounts",
      topic: "מסים נטו",
      prompt: `מס הכנסה ${money(income)}, מס חברות ${money(corporate)} ותשלומי העברה ${money(transfers)}. אין מסים עקיפים ואין סובסידיות. מהו Tn?`,
      correct: money(net),
      distractors: [
        money(income + corporate),
        money(income + corporate + transfers),
        money(income - transfers),
        money(corporate - transfers),
      ],
      explanation: `TD = ${money(income)} + ${money(corporate)} = ${money(income + corporate)}. Tn = TD − TR = ${money(income + corporate)} − ${money(transfers)} = ${money(net)}.`,
    });
  });
}

function exampleThree(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const product = hundreds(draw, [2000, 3000, 4000, 5000]);
    const personal = hundreds(draw, [200, 400, 600, 800]);
    const government = hundreds(draw, [300, 500, 700, 900]);
    const surplus = hundreds(draw, [100, 200, 300, 400]);
    const direct = hundreds(draw, [400, 600, 800, 1000]);
    const transfers = hundreds(draw, [100, 200, 300]);
    const net = direct - transfers;
    if (net <= 0 || net >= government + 2000) return null;
    const deficit = government - net;
    const publicSaving = -deficit;
    const investment = personal + publicSaving + surplus;
    const consumption = product + surplus - government - investment;
    if (consumption <= 0 || investment === 0) return null;
    return draft({
      id: "l1-ex3",
      lessonId: "national-accounts",
      topic: "שלושה דוחות",
      prompt: `Y = ${money(product)}, Sp = ${money(personal)}, G = ${money(government)}, עודף יבוא ${money(surplus)}, מסים ישירים ${money(direct)}, תשלומי העברה ${money(transfers)}, ו־Sb = 0. מהם Tn, I ו־C?`,
      correct: `Tn = ${money(net)}, I = ${money(investment)}, C = ${money(consumption)}`,
      distractors: [
        `Tn = ${money(direct)}, I = ${money(investment)}, C = ${money(consumption)}`,
        `Tn = ${money(net)}, I = ${money(personal)}, C = ${money(consumption)}`,
        `Tn = ${money(net)}, I = ${money(investment + surplus)}, C = ${money(product - government)}`,
        `Tn = ${money(direct + transfers)}, I = ${money(investment)}, C = ${money(consumption)}`,
      ],
      explanation: `Tn = ${money(direct)} − ${money(transfers)} = ${money(net)}. BD = ${money(deficit)}, ולכן SG = ${money(publicSaving)}. I = ${money(personal)} + ${money(publicSaving)} + ${money(surplus)} = ${money(investment)}. C = Y + עודף − G − I = ${money(consumption)}.`,
    });
  });
}

function exampleFive(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const government = hundreds(draw, [400, 600, 700, 900]);
    const personal = hundreds(draw, [150, 200, 400, 600]);
    const ofEconomy = hundreds(draw, [100, 250, 350, 500]);
    const surplus = hundreds(draw, [50, 100, 200]);
    const disposable = hundreds(draw, [1200, 1600, 1800, 2400]);
    const publicSaving = ofEconomy - personal;
    const deficit = -publicSaving;
    const net = government - deficit;
    const consumption = disposable - personal;
    const investment = ofEconomy + surplus;
    const product = disposable + net;
    if (consumption <= 0 || net <= 0 || investment <= 0) return null;
    const word = publicSaving > 0 ? "עודף" : "גירעון";
    return draft({
      id: "l1-ex5",
      lessonId: "national-accounts",
      topic: "עודף או גירעון",
      prompt: `G = ${money(government)}, Sp = ${money(personal)}, השקעה נקייה של המשק ${money(ofEconomy)}, עודף יבוא ${money(surplus)}, Yd = ${money(disposable)} ו־Sb = 0. מה נכון?`,
      correct: `יש ${word} של ${money(Math.abs(publicSaving))}, I = ${money(investment)} ו־Y = ${money(product)}`,
      distractors: [
        `יש ${publicSaving > 0 ? "גירעון" : "עודף"} של ${money(Math.abs(publicSaving))}, I = ${money(investment)} ו־Y = ${money(product)}`,
        `יש ${word} של ${money(Math.abs(publicSaving))}, I = ${money(ofEconomy)} ו־Y = ${money(disposable)}`,
        `יש ${word} של ${money(government)}, I = ${money(investment)} ו־Y = ${money(product)}`,
        `C = ${money(disposable)} ו־I = ${money(personal)}`,
      ],
      explanation: `C = ${money(disposable)} − ${money(personal)} = ${money(consumption)}. SG = ${money(ofEconomy)} − ${money(personal)} = ${money(publicSaving)}, כלומר ${word} של ${money(Math.abs(publicSaving))}. TN = ${money(net)}. I = ${money(ofEconomy)} + ${money(surplus)} = ${money(investment)}. Y = ${money(product)}.`,
    });
  });
}

function depreciation(rng: Rng): SessionQuestion {
  const grossY = hundreds(rng, [1000, 1500, 2000, 2800, 4000]);
  const grossI = hundreds(rng, [200, 300, 400, 600, 800]);
  const wear = hundreds(rng, [40, 50, 80, 100, 150]);
  if (wear >= grossI) return depreciation(child(rng));
  const netY = grossY - wear;
  const netI = grossI - wear;
  return draft({
    id: "l1-depr",
    lessonId: "national-accounts",
    topic: "גולמי ונקי",
    prompt: `תוצר גולמי ${money(grossY)}, השקעה גולמית ${money(grossI)} ופחת ${money(wear)}. מהם התוצר הנקי וההשקעה הנקייה?`,
    correct: `Y = ${money(netY)}, I = ${money(netI)}`,
    distractors: [
      `Y = ${money(netY)}, I = ${money(grossI)}`,
      `Y = ${money(grossY)}, I = ${money(netI)}`,
      `Y = ${money(grossY - wear * 2)}, I = ${money(grossI - wear * 2)}`,
      `Y = ${money(grossY)}, I = ${money(grossI)}`,
    ],
    explanation: `אותו פחת יורד משניהם. Y נקי = ${money(grossY)} − ${money(wear)} = ${money(netY)}. I נקי = ${money(grossI)} − ${money(wear)} = ${money(netI)}.`,
  });
}

function nationalIncome(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const wages = hundreds(draw, [400, 500, 800, 1200]);
    const rents = hundreds(draw, [100, 150, 200]);
    const interest = hundreds(draw, [50, 80, 100]);
    const undistributed = hundreds(draw, [80, 120, 200]);
    const dividends = hundreds(draw, [60, 80, 150]);
    const corporate = hundreds(draw, [40, 50, 100]);
    const government = hundreds(draw, [150, 200, 300]);
    const incomeTax = hundreds(draw, [80, 100, 150]);
    const transfers = hundreds(draw, [20, 30, 50]);
    const consumption = hundreds(draw, [400, 600, 900, 1200]);
    const surplus = hundreds(draw, [50, 100, 150]);
    const product = wages + rents + interest + corporate + dividends + undistributed;
    const net = incomeTax + corporate - transfers;
    const business = undistributed;
    const disposable = product - net - business;
    const personal = disposable - consumption;
    const deficit = government - net;
    const publicSaving = -deficit;
    const investment = personal + business + publicSaving + surplus;
    if (disposable <= 0 || consumption <= 0 || net <= 0) return null;
    return draft({
      id: "l1-income",
      lessonId: "national-accounts",
      topic: "הכנסה לאומית",
      prompt: `שכר ${money(wages)}, רנטות ${money(rents)}, ריבית ${money(interest)}, רווחים שלא חולקו ${money(undistributed)}, דיבידנדים ${money(dividends)}, מס חברות ${money(corporate)}. G = ${money(government)}, מס הכנסה ${money(incomeTax)}, העברות ${money(transfers)}, C = ${money(consumption)}, עודף יבוא ${money(surplus)}. מהם Y, I ו־Sp?`,
      correct: `Y = ${money(product)}, I = ${money(investment)}, Sp = ${money(personal)}`,
      distractors: [
        `Y = ${money(product - corporate)}, I = ${money(investment)}, Sp = ${money(personal)}`,
        `Y = ${money(product)}, I = ${money(personal + business + publicSaving)}, Sp = ${money(personal)}`,
        `Y = ${money(wages + rents + interest)}, I = ${money(investment)}, Sp = ${money(disposable)}`,
        `Y = ${money(product + dividends)}, I = ${money(surplus)}, Sp = ${money(personal)}`,
      ],
      explanation: `Y = ${money(product)}. Tn = ${money(incomeTax)} + ${money(corporate)} − ${money(transfers)} = ${money(net)}. Sb = ${money(business)}. Yd = ${money(disposable)}, Sp = ${money(personal)}. SG = ${money(publicSaving)}. I = ${money(investment)}. ההשקעה של המשק היא ${money(personal + business + publicSaving)}, לא I.`,
    });
  });
}

function reviewValueAdded(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const salesA = hundreds(draw, [8000, 10000, 13000, 15000]);
    const salesB = hundreds(draw, [9000, 12000, 15000, 18000]);
    const inventoryB = hundreds(draw, [1000, 1500, 2000]);
    const purchasesB = hundreds(draw, [2000, 3000, 5000]);
    const wages = hundreds(draw, [2000, 3000, 4000]);
    const govPurchases = hundreds(draw, [1000, 1500, 2000]);
    const firmWages = hundreds(draw, [4000, 7000, 9000]);
    if (purchasesB >= salesA) return null;
    const valueB = salesB + inventoryB - purchasesB;
    if (valueB <= 0) return null;
    const product = salesA + valueB + wages;
    const government = wages + govPurchases;
    const consumption = salesA + salesB - purchasesB - govPurchases;
    const investment = inventoryB;
    if (consumption <= 0 || consumption + government + investment !== product) return null;
    return draft({
      id: "l1-review",
      lessonId: "national-accounts",
      topic: "תרגיל חזרה",
      prompt: `פירמה א': מכירות ${money(salesA)}, בלי מלאי ובלי רכישות, ושכר עובדים ${money(firmWages)}. פירמה ב': מכירות ${money(salesB)}, מלאי +${money(inventoryB)}, רכישות ${money(purchasesB)}. שכר ממשלה ${money(wages)} ורכישות ממשלה ${money(govPurchases)}. מהם Y ו־C?`,
      correct: `Y = ${money(product)} ו־C = ${money(consumption)}`,
      distractors: [
        `Y = ${money(product + firmWages)} ו־C = ${money(consumption)}`,
        `Y = ${money(product)} ו־C = ${money(consumption + govPurchases)}`,
        `Y = ${money(salesA + valueB)} ו־C = ${money(consumption)}`,
        `Y = ${money(product)} ו־C = ${money(salesA + salesB)}`,
      ],
      explanation: `מתעלמים משכר הפירמות. ערך מוסף ב' = ${money(valueB)}. Y = ${money(salesA)} + ${money(valueB)} + ${money(wages)} = ${money(product)}. G = ${money(government)}, I = ${money(investment)}, C = ${money(consumption)}.`,
    });
  });
}

function ofVersusIn(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const personal = hundreds(draw, [200, 400, 700, 1100]);
    const business = hundreds(draw, [0, 100, 150, 300]);
    const publicSaving = hundreds(draw, [-400, -200, -100, 100, 200]);
    const surplus = hundreds(draw, [50, 100, 200, 300]);
    const ofEconomy = personal + business + publicSaving;
    const investment = ofEconomy + surplus;
    if (ofEconomy === 0 || investment <= 0 || ofEconomy === investment) return null;
    return draft({
      id: "l1-of-in",
      lessonId: "national-accounts",
      topic: "של המשק",
      prompt: `Sp = ${money(personal)}, Sb = ${money(business)}, Sg = ${money(publicSaving)}, עודף יבוא ${money(surplus)}. מהי ההשקעה הנקייה של המשק, ומהי ההשקעה במשק?`,
      correct: `של המשק ${money(ofEconomy)}, במשק ${money(investment)}`,
      distractors: [
        `של המשק ${money(investment)}, במשק ${money(ofEconomy)}`,
        `של המשק ${money(ofEconomy)}, במשק ${money(ofEconomy)}`,
        `של המשק ${money(personal)}, במשק ${money(investment)}`,
        `של המשק ${money(ofEconomy + surplus)}, במשק ${money(surplus)}`,
      ],
      explanation: `של המשק = ${money(personal)} + ${money(business)} + ${money(publicSaving)} = ${money(ofEconomy)}. במשק, I = ${money(ofEconomy)} + ${money(surplus)} = ${money(investment)}.`,
    });
  });
}

function solveSurplus(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const product = hundreds(draw, [2000, 3000, 4000, 6000]);
    const consumption = hundreds(draw, [800, 1200, 1800, 2500]);
    const government = hundreds(draw, [400, 600, 900, 1200]);
    const investment = hundreds(draw, [300, 500, 800, 1000]);
    const surplus = consumption + government + investment - product;
    if (surplus === 0) return null;
    const ofEconomy = investment - surplus;
    const word = surplus > 0 ? "עודף יבוא" : "עודף יצוא";
    return draft({
      id: "l1-surplus",
      lessonId: "national-accounts",
      topic: "עודף יבוא",
      prompt: `Y = ${money(product)}, C = ${money(consumption)}, G = ${money(government)}, I = ${money(investment)}. מהו עודף היבוא, ומהי ההשקעה של המשק אם שלושת החסכונות מממנים את I פחות העודף?`,
      correct: `${word} ${money(Math.abs(surplus))}, וההשקעה של המשק ${money(ofEconomy)}`,
      distractors: [
        `${surplus > 0 ? "עודף יצוא" : "עודף יבוא"} ${money(Math.abs(surplus))}, וההשקעה של המשק ${money(ofEconomy)}`,
        `${word} ${money(Math.abs(surplus))}, וההשקעה של המשק ${money(investment)}`,
        `${word} ${money(product)}, וההשקעה של המשק ${money(ofEconomy)}`,
        `אין סחר, וההשקעה של המשק ${money(investment)}`,
      ],
      explanation: `C + G + I − Y = ${money(surplus)}. ${surplus > 0 ? "חיובי הוא עודף יבוא." : "שלילי הוא עודף יצוא."} ההשקעה של המשק = I − עודף היבוא = ${money(ofEconomy)}.`,
    });
  });
}

function nationalSaving(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const product = hundreds(draw, [4000, 6000, 8000, 10000]);
    const consumption = hundreds(draw, [2000, 3000, 4500]);
    const government = hundreds(draw, [800, 1200, 1600, 2000]);
    const saving = product - consumption - government;
    if (saving <= 0 || consumption + government >= product) return null;
    return draft({
      id: "l1-saving",
      lessonId: "national-accounts",
      topic: "חיסכון לאומי",
      prompt: `Y = ${money(product)}, C = ${money(consumption)} ו־G = ${money(government)}. מהו החיסכון של המשק?`,
      correct: money(saving),
      distractors: [
        money(product - consumption),
        money(consumption + government),
        money(product - government),
        money(saving + government),
      ],
      explanation: `החיסכון הלאומי = Y − C − G = ${money(product)} − ${money(consumption)} − ${money(government)} = ${money(saving)}. זה Sp + Sb + Sg, לא I.`,
    });
  });
}

function household(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const wage = hundreds(draw, [60000, 80000, 96000, 120000]);
    const gains = hundreds(draw, [5000, 10000, 15000]);
    const allowances = hundreds(draw, [2000, 4000, 6000]);
    const food = hundreds(draw, [30000, 45000, 60000, 70000]);
    const interest = hundreds(draw, [500, 1000, 2000]);
    const principal = hundreds(draw, [8000, 9000, 20000]);
    const shares = hundreds(draw, [15000, 30000, 40000]);
    const income = wage + gains + allowances;
    const consumption = food + interest;
    const saving = income - consumption;
    if (saving <= 0) return null;
    return draft({
      id: "l2-family",
      lessonId: "consumption",
      topic: "משק בית",
      prompt: `שכר נטו ${money(wage)}, רווחי הון ${money(gains)}, קצבאות ${money(allowances)}. מזון וביגוד ${money(food)}, ריבית על הלוואות ${money(interest)}. קרן משכנתה ${money(principal)} ורכישת מניות ${money(shares)}. מהו Sp?`,
      correct: money(saving),
      distractors: [
        money(income - food),
        money(income - consumption - principal),
        money(income - consumption - shares),
        money(wage - food),
      ],
      explanation: `Yd = ${money(wage)} + ${money(gains)} + ${money(allowances)} = ${money(income)}. C = ${money(food)} + ${money(interest)} = ${money(consumption)}. הקרן והמניות לא נכנסות. Sp = ${money(saving)}.`,
    });
  });
}

function rentAndLoss(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const wage = hundreds(draw, [100000, 140000, 160000]);
    const rent = hundreds(draw, [20000, 40000, 50000]);
    const loss = hundreds(draw, [10000, 20000, 30000]);
    const allowances = hundreds(draw, [3000, 5500, 8000]);
    const consumption = hundreds(draw, [70000, 90000, 110000]);
    const income = wage + rent - loss + allowances;
    const saving = income - consumption;
    if (income <= consumption || income <= 0) return null;
    return draft({
      id: "l2-rent",
      lessonId: "consumption",
      topic: "השכרה והפסד",
      prompt: `שכר נטו ${money(wage)}, הכנסה מהשכרת נכס ${money(rent)}, הפסד הון ${money(loss)}, קצבאות ${money(allowances)}. צריכה ${money(consumption)}. מהם Yd ו־Sp?`,
      correct: `Yd = ${money(income)} ו־Sp = ${money(saving)}`,
      distractors: [
        `Yd = ${money(wage + rent + allowances)} ו־Sp = ${money(wage + rent + allowances - consumption)}`,
        `Yd = ${money(income)} ו־Sp = ${money(consumption)}`,
        `Yd = ${money(wage - loss)} ו־Sp = ${money(saving)}`,
        `Yd = ${money(income + loss)} ו־Sp = ${money(saving + loss)}`,
      ],
      explanation: `ההשכרה נכנסת, הפסד ההון יורד, והקצבאות נכנסות. Yd = ${money(income)}. Sp = ${money(income)} − ${money(consumption)} = ${money(saving)}.`,
    });
  });
}

function excludePrincipal(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const income = hundreds(draw, [120000, 160000, 200000]);
    const food = hundreds(draw, [50000, 70000, 85000]);
    const interest = hundreds(draw, [5000, 10000, 15000]);
    const principal = hundreds(draw, [20000, 40000, 60000]);
    const shares = hundreds(draw, [20000, 40000, 50000]);
    const consumption = food + interest;
    const saving = income - consumption;
    if (saving <= 0) return null;
    return draft({
      id: "l2-principal",
      lessonId: "consumption",
      topic: "מה נכנס ל־C",
      prompt: `Yd = ${money(income)}. מזון ומוצרים ${money(food)}, ריבית ${money(interest)}, קרן משכנתה ${money(principal)} ומניות ${money(shares)}. מהם C ו־Sp?`,
      correct: `C = ${money(consumption)} ו־Sp = ${money(saving)}`,
      distractors: [
        `C = ${money(food)} ו־Sp = ${money(income - food)}`,
        `C = ${money(consumption + principal)} ו־Sp = ${money(income - consumption - principal)}`,
        `C = ${money(consumption + shares)} ו־Sp = ${money(saving - shares)}`,
        `C = ${money(food + interest + principal + shares)} ו־Sp = ${money(income - food - interest - principal - shares)}`,
      ],
      explanation: `C = ${money(food)} + ${money(interest)} = ${money(consumption)}. הקרן והמניות לא נכנסות. Sp = ${money(saving)}.`,
    });
  });
}

function negativeSaving(rng: Rng): SessionQuestion {
  const income = hundreds(rng, [4000, 6000, 8000, 10000]);
  const extra = pick([2, 3, 4], rng);
  const consumption = income + (income * extra) / 10;
  const saving = income - consumption;
  return draft({
    id: "l2-negative",
    lessonId: "consumption",
    topic: "חיסכון שלילי",
    prompt: `Yd = ${money(income)} ו־C = ${money(consumption)}, ואין נתון על שינוי בהכנסה. מה נכון?`,
    correct: `Sp = ${money(saving)}, ו־APS שלילית`,
    distractors: [
      `Sp = ${money(Math.abs(saving))}, ו־APS חיובית`,
      `MPC = ${decimal(extra)} ו־MPS = ${decimal(10 - extra)}`,
      `APC + APS = 0`,
      `Sp = 0, כי אי אפשר לצרוך יותר מההכנסה`,
    ],
    explanation: `Sp = ${money(income)} − ${money(consumption)} = ${money(saving)}. APS = Sp / Yd = ${decimal(-extra)}. בלי שינוי בהכנסה אי אפשר לחשב MPC.`,
  });
}

function marginalChange(rng: Rng): SessionQuestion {
  const delta = hundreds(rng, [500, 1000, 2000]);
  const tenths = pick([5, 6, 7, 8, 9], rng);
  const deltaC = (delta * tenths) / 10;
  const firstApc = pick([8, 9], rng);
  return draft({
    id: "l2-mpc",
    lessonId: "consumption",
    topic: "נטייה שולית",
    prompt: `ההכנסה עלתה ב־${money(delta)} והצריכה ב־${money(deltaC)}. ברמת ההכנסה הראשונה APC היה ${decimal(firstApc)}, ואחר כך הוא ירד. מהם MPC ו־MPS?`,
    correct: `MPC = ${decimal(tenths)} ו־MPS = ${decimal(10 - tenths)}`,
    distractors: [
      `MPC = ${decimal(firstApc)} ו־MPS = ${decimal(10 - firstApc)}`,
      `MPC = ${decimal(10 - tenths)} ו־MPS = ${decimal(tenths)}`,
      `MPC = ${decimal(tenths)} ו־MPS = ${decimal(tenths)}`,
      `MPC = ${decimal(firstApc - 1)} ו־MPS = ${decimal(11 - firstApc)}`,
      `MPC = ${decimal(10 - firstApc)} ו־MPS = ${decimal(firstApc)}`,
      `MPC = ${decimal(10)} ו־MPS = ${decimal(0)}`,
    ],
    explanation: `MPC = ${money(deltaC)} / ${money(delta)} = ${decimal(tenths)}. MPS = 1 − MPC = ${decimal(10 - tenths)}. ${decimal(firstApc)} הוא APC, לא MPC.`,
  });
}

function twoLevels(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const first = hundreds(draw, [4000, 5000, 6000]);
    const delta = hundreds(draw, [1000, 2000, 2500]);
    const tenths = pick([6, 7, 8], draw);
    const firstApc = pick([12, 14, 15], draw);
    const firstC = (first * firstApc) / 10;
    const deltaC = (delta * tenths) / 10;
    const second = first + delta;
    const secondC = firstC + deltaC;
    const secondApcTenths = Math.round((secondC / second) * 10);
    if (secondApcTenths >= firstApc || secondApcTenths <= 10) return null;
    if (Math.abs(secondC / second - secondApcTenths / 10) > 0.02) return null;
    return draft({
      id: "l2-levels",
      lessonId: "consumption",
      topic: "שתי רמות",
      prompt: `מ־Yd של ${money(first)} עם C של ${money(firstC)} עולים ל־Yd של ${money(second)} עם C של ${money(secondC)}. מה נכון?`,
      correct: `MPC = ${decimal(tenths)}, ובשתיהן APC גדול מ־1`,
      distractors: [
        `MPC = ${decimal(firstApc > 10 ? firstApc - 10 : firstApc)}, ובשתיהן APC גדול מ־1`,
        `MPC גדול מ־1`,
        `APC עולה עם ההכנסה`,
        `MPC = ${decimal(tenths)} ו־APC קטן מ־1`,
      ],
      explanation: `ΔYd = ${money(delta)}, ΔC = ${money(deltaC)}, ולכן MPC = ${decimal(tenths)}. APC בראשונה ${decimal(firstApc)} ובשנייה בערך ${decimal(secondApcTenths)}, ושתיהן מעל 1. APC יורד.`,
    });
  });
}

function linearConsumption(rng: Rng): SessionQuestion {
  const autonomous = hundreds(rng, [100, 200, 400, 800]);
  const slope = pick([5, 6, 7, 8, 9], rng);
  const income = hundreds(rng, [1000, 2000, 3000, 4000, 5000]);
  const consumption = autonomous + (slope * income) / 10;
  return draft({
    id: "l2-linear",
    lessonId: "consumption",
    topic: "פונקציה ליניארית",
    prompt: `C = ${money(autonomous)} + ${decimal(slope)}Yd. מהי הצריכה כש־Yd = ${money(income)}?`,
    correct: money(consumption),
    distractors: [
      money((slope * income) / 10),
      money(autonomous + income),
      money(consumption + autonomous),
      money(income - consumption),
    ],
    explanation: `C = ${money(autonomous)} + ${decimal(slope)} × ${money(income)} = ${money(autonomous)} + ${money((slope * income) / 10)} = ${money(consumption)}. MPS = ${decimal(10 - slope)}.`,
  });
}

function israelFamily(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const autonomous = hundreds(draw, [800, 1200, 1800, 2400]);
    const slope = pick([5, 6, 7, 8], draw);
    const income = hundreds(draw, [2000, 3000, 4000, 5000]);
    const consumption = autonomous + (slope * income) / 10;
    if (consumption <= income) return null;
    const saving = income - consumption;
    const apsTenths = Math.round((saving / income) * 10);
    if (Math.abs(saving / income - apsTenths / 10) > 0.001) return null;
    return draft({
      id: "l2-israel",
      lessonId: "consumption",
      topic: "משפחת ישראל",
      prompt: `C = ${money(autonomous)} + ${decimal(slope)}Yd. מהם C ו־APS כש־Yd = ${money(income)}?`,
      correct: `C = ${money(consumption)} ו־APS = ${decimal(apsTenths)}`,
      distractors: [
        `C = ${money(consumption)} ו־APS = ${decimal(10 - slope)}`,
        `C = ${money((slope * income) / 10)} ו־APS = ${decimal(apsTenths)}`,
        `C = ${money(autonomous)} ו־APS = ${decimal(-slope)}`,
        `C = ${money(consumption)} ו־APS = ${decimal(slope)}`,
      ],
      explanation: `C = ${money(autonomous)} + ${money((slope * income) / 10)} = ${money(consumption)}. Sp = ${money(saving)}. APS = ${decimal(apsTenths)}. MPS = ${decimal(10 - slope)}, וזו לא APS.`,
    });
  });
}

function arrowTable(rng: Rng): SessionQuestion {
  const first = hundreds(rng, [100, 200, 400]);
  const second = first * 2;
  const firstC = (first * 9) / 10;
  const deltaTenths = pick([6, 7, 8], rng);
  const deltaC = (first * deltaTenths) / 10;
  const secondC = firstC + deltaC;
  return draft({
    id: "l2-arrow",
    lessonId: "consumption",
    topic: "טבלת החצים",
    prompt: `מ־Yd של ${money(first)} עם C של ${money(firstC)}, עולים ל־Yd של ${money(second)} עם C של ${money(secondC)}. מהם MPC ו־MPS?`,
    correct: `${decimal(deltaTenths)} ו־${decimal(10 - deltaTenths)}`,
    distractors: [
      `0.9 ו־0.1`,
      `${decimal(10 - deltaTenths)} ו־${decimal(deltaTenths)}`,
      `${decimal(deltaTenths)} ו־${decimal(deltaTenths)}`,
      `1 ו־0`,
    ],
    explanation: `ΔYd = ${money(first)}, ΔC = ${money(deltaC)}, ΔSp = ${money(first - deltaC)}. MPC = ${decimal(deltaTenths)} ו־MPS = ${decimal(10 - deltaTenths)}. 0.9 הוא ה־APC ההתחלתי.`,
  });
}

function decreasingSlice(rng: Rng): SessionQuestion {
  const previous = pick([6, 7, 8, 9], rng);
  const step = hundreds(rng, [100, 200]);
  const bound = (step * previous) / 10;
  return draft({
    id: "l2-decrease",
    lessonId: "consumption",
    topic: "נטייה פוחתת",
    choiceCount: 5,
    prompt: `MPC של השנה האחרונה הוא ${decimal(previous)}, והוא פוחת. ההכנסה הבאה גדלה ב־${money(step)}. במה תגדל הצריכה?`,
    correct: `בפחות מ־${money(bound)}`,
    distractors: [
      `ב־${money(bound)} בדיוק`,
      `ביותר מ־${money(bound)}`,
      `החיסכון יקטן`,
      `ב־${money(step - bound)} בדיוק`,
    ],
    explanation: `אם MPC נשאר ${decimal(previous)}, ΔC = ${money(bound)} ו־ΔSp = ${money(step - bound)}. כשהוא פוחת, ΔC קטן מ־${money(bound)} ו־ΔSp גדול מ־${money(step - bound)}.`,
  });
}

function transfer(rng: Rng): SessionQuestion {
  const amount = hundreds(rng, [100, 200, 500, 1000]);
  const rich = pick([4, 5], rng);
  const poor = pick([7, 8, 9], rng);
  const down = (amount * rich) / 10;
  const up = (amount * poor) / 10;
  const net = up - down;
  return draft({
    id: "l2-transfer",
    lessonId: "consumption",
    topic: "העברת הכנסות",
    choiceCount: 5,
    prompt: `פונקציה זהה ו־MPC פוחת. מעבירים ${money(amount)} מעשיר עם MPC ${decimal(rich)} לעני עם MPC ${decimal(poor)}. מה קורה לסך הצריכה?`,
    correct: `עולה ב־${money(net)}`,
    distractors: [
      `יורד ב־${money(net)}`,
      `לא משתנה`,
      `יורד ב־${money(down)}`,
      `עולה ב־${money(up)}`,
      `אי אפשר לדעת`,
    ],
    explanation: `העשיר מוריד ${money(down)}. העני מוסיף ${money(up)}. הסך עולה ב־${money(net)}. ב־MPC קבוע וזהה הסך לא היה זז.`,
  });
}

function usedGood(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const first = hundreds(draw, [150000, 180000, 200000, 250000]);
    const second = hundreds(draw, [80000, 100000, 120000, 150000]);
    if (second >= first) return null;
    return draft({
      id: "l2-used",
      lessonId: "consumption",
      topic: "מוצר משומש",
      prompt: `רכב נמכר מהניילון ב־${money(first)} ואחר כך ב־${money(second)}. כמה נכנס לצריכה?`,
      correct: money(first),
      distractors: [money(first + second), money(second), money(first - second), money(second * 2)],
      explanation: `רק המכירה הראשונה, מהניילון, נספרת: ${money(first)}. המכירה המשומשת ב־${money(second)} לא נכנסת שוב.`,
    });
  });
}

function flatConsumption(rng: Rng): SessionQuestion {
  const consumption = hundreds(rng, [8000, 10000, 12000]);
  const first = hundreds(rng, [5000, 6000, 7000]);
  const second = first + hundreds(rng, [2000, 3000, 4000]);
  return draft({
    id: "l2-flat",
    lessonId: "consumption",
    topic: "צריכה שלא זזה",
    prompt: `הצריכה נשארה ${money(consumption)} כשההכנסה עלתה מ־${money(first)} ל־${money(second)}. מה פסול בדוגמה הזו?`,
    correct: "עלייה בהכנסה לא יכולה להשאיר את הצריכה בלי לעלות",
    distractors: [
      "אפשר לצרוך יותר מההכנסה, ולכן הדוגמה תקינה",
      "MPC יכול להיות 0 בפונקציה ליניארית",
      "APC גדול מ־1 הוא מה שפסול כאן",
      "החיסכון חייב לקטון",
    ],
    explanation: `ΔC = 0 כש־ΔYd = ${money(second - first)}, כלומר MPC = 0. נטייה שולית תמיד חיובית, ולכן הצריכה חייבת לעלות. APC יכול להיות גדול מ־1, וזה לא הפגם כאן.`,
  });
}

function incomeDrop(rng: Rng): SessionQuestion {
  const low = hundreds(rng, [100, 200, 400]);
  const high = low * 2;
  const tenths = pick([6, 7, 8], rng);
  const highC = (high * 8) / 10;
  const lowC = highC - (low * tenths) / 10;
  return draft({
    id: "l2-drop",
    lessonId: "consumption",
    topic: "ירידת הכנסה",
    prompt: `Yd יורדת מ־${money(high)} ל־${money(low)}, ו־C יורדת מ־${money(highC)} ל־${money(lowC)}. מהו MPC?`,
    correct: decimal(tenths),
    distractors: [decimal(-tenths), decimal(10 - tenths), decimal(8), "1"],
    explanation: `ΔYd = ${money(-low)} ו־ΔC = ${money(lowC - highC)}. מינוס חלקי מינוס הוא פלוס, ולכן MPC = ${decimal(tenths)}.`,
  });
}

function reviewReports(rng: Rng): SessionQuestion {
  return attempt(rng, (draw) => {
    const government = hundreds(draw, [2000, 3000, 3300, 4000]);
    const personal = hundreds(draw, [1500, 2000, 2800, 3500]);
    const business = hundreds(draw, [400, 800, 1300]);
    const deficit = hundreds(draw, [600, 1000, 1500, 1800]);
    const disposable = hundreds(draw, [8000, 10000, 11200, 14000]);
    const investment = hundreds(draw, [3000, 4500, 6000, 7000]);
    const direct = hundreds(draw, [1500, 2000, 2500]);
    const consumption = disposable - personal;
    const net = direct - hundreds(draw, [200, 400, 500, 800]);
    if (net <= 0 || net >= direct || consumption <= 0) return null;
    const transfers = direct - net;
    const publicSaving = -deficit;
    const national = personal + business + publicSaving;
    const surplus = investment - national;
    const uses = consumption + government + investment;
    const product = uses - surplus;
    if (surplus <= 0 || product <= 0 || national <= 0) return null;
    return draft({
      id: "l2-review-reports",
      lessonId: "consumption",
      topic: "תרגיל חזרה",
      prompt: `G = ${money(government)}, Sp = ${money(personal)}, Sb = ${money(business)}, BD = ${money(deficit)}, Yd = ${money(disposable)}, I = ${money(investment)}. מסים לפני העברות ${money(direct)}, ו־Tn = ${money(net)}. מהם C, תשלומי ההעברה ו־Y?`,
      correct: `C = ${money(consumption)}, העברות ${money(transfers)}, Y = ${money(product)}`,
      distractors: [
        `C = ${money(disposable)}, העברות ${money(transfers)}, Y = ${money(product)}`,
        `C = ${money(consumption)}, העברות ${money(direct)}, Y = ${money(product)}`,
        `C = ${money(consumption)}, העברות ${money(transfers)}, Y = ${money(uses)}`,
        `C = ${money(consumption + 100)}, העברות ${money(transfers + 100)}, Y = ${money(product)}`,
      ],
      explanation: `C = ${money(disposable)} − ${money(personal)} = ${money(consumption)}. העברות = ${money(direct)} − ${money(net)} = ${money(transfers)}. SG = ${money(publicSaving)}. שלושת החסכונות = ${money(national)}. עודף יבוא = ${money(surplus)}. Y = ${money(uses)} − ${money(surplus)} = ${money(product)}. ההשקעה של המשק היא ${money(national)}, לא I.`,
    });
  });
}

const lessonOne = [
  bakery,
  exampleOne,
  exampleTwo,
  cotton,
  boardInvestment,
  budget,
  netTaxes,
  exampleThree,
  exampleFive,
  depreciation,
  nationalIncome,
  reviewValueAdded,
  ofVersusIn,
  solveSurplus,
  nationalSaving,
];

const lessonTwo = [
  household,
  rentAndLoss,
  excludePrincipal,
  negativeSaving,
  marginalChange,
  twoLevels,
  linearConsumption,
  israelFamily,
  arrowTable,
  decreasingSlice,
  transfer,
  usedGood,
  flatConsumption,
  incomeDrop,
  reviewReports,
];

export function generateForLesson(
  lessonId: string,
  rng: Rng,
  options: { choices?: 4 | 5 } = {},
): SessionQuestion[] {
  const templates = lessonId === "national-accounts" ? lessonOne : lessonId === "consumption" ? lessonTwo : [];
  preferredChoices = options.choices ?? 4;
  try {
    return templates.map((template) => template(rng));
  } finally {
    preferredChoices = 4;
  }
}

/** A fresh draw of one template, with new numbers. Null when the id is not a template. */
export function generateOne(lessonId: string, templateId: string, rng: Rng): SessionQuestion | null {
  return generateForLesson(lessonId, rng).find((question) => question.id === templateId) ?? null;
}

export function templateIds(lessonId: string) {
  return generateForLesson(lessonId, mulberry32(1)).map((question) => question.id);
}
