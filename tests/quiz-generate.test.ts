import assert from "node:assert/strict";
import test from "node:test";
import { generateForLesson } from "../lib/quiz-generate.ts";
import { mulberry32 } from "../lib/rng.ts";
import { shuffleChoices } from "../lib/quiz-session.ts";

function numbers(text: string) {
  return [...text.matchAll(/[−-]?\d[\d,]*(?:\.\d+)?/g)].map((match) =>
    Number(match[0].replaceAll(",", "").replaceAll("−", "-")),
  );
}

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} vs ${expected}`);
}

function assertWellFormed(question: ReturnType<typeof generateForLesson>[number]) {
  assert.equal(question.choices.length, 4);
  assert.equal(new Set(question.choices).size, 4);
  assert.equal(question.answer, 0);
  assert.equal(question.calc, true);
  assert.ok(question.explanation.length > 12);
}

test("national-accounts templates match the lecture identities", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const questions = generateForLesson("national-accounts", mulberry32(seed));
    assert.equal(questions.length, 6);
    for (const question of questions) assertWellFormed(question);

    const added = questions.find((question) => question.id === "l1-gen-va");
    assert.ok(added);
    const [sales, inventory, purchases] = numbers(added.prompt);
    assert.equal(numbers(added.choices[0])[0], sales + inventory - purchases);

    const uses = questions.find((question) => question.id === "l1-gen-uses");
    assert.ok(uses);
    const [product, consumption, government, imports, exports] = numbers(uses.prompt);
    assert.equal(numbers(uses.choices[0])[0], product + imports - consumption - government - exports);

    const budget = questions.find((question) => question.id === "l1-gen-budget");
    assert.ok(budget);
    const [g, taxes] = numbers(budget.prompt);
    const [deficit, publicSaving] = numbers(budget.choices[0]);
    assert.equal(deficit, g - taxes);
    assert.equal(publicSaving, taxes - g);

    const income = questions.find((question) => question.id === "l1-gen-yd");
    assert.ok(income);
    const [y, tn, sb, c] = numbers(income.prompt);
    const [yd, sp] = numbers(income.choices[0]);
    assert.equal(yd, y - tn - sb);
    assert.equal(sp, yd - c);

    const firms = questions.find((question) => question.id === "l1-gen-firms");
    assert.ok(firms);
    const [salesA, inventoryA, salesB, inventoryB, purchasesB, wages] = numbers(firms.prompt);
    assert.equal(
      numbers(firms.choices[0])[0],
      salesA + inventoryA + (salesB + inventoryB - purchasesB) + wages,
    );

    const net = questions.find((question) => question.id === "l1-gen-net");
    assert.ok(net);
    const [grossY, grossI, wear] = numbers(net.prompt);
    const [netY, netI] = numbers(net.choices[0]);
    assert.equal(netY, grossY - wear);
    assert.equal(netI, grossI - wear);
  }
});

test("consumption templates match Yd, APC and MPC", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const questions = generateForLesson("consumption", mulberry32(seed));
    assert.equal(questions.length, 6);
    for (const question of questions) assertWellFormed(question);

    const yd = questions.find((question) => question.id === "l2-gen-yd");
    assert.ok(yd);
    const [y, tn, sb] = numbers(yd.prompt);
    assert.equal(numbers(yd.choices[0])[0], y - tn - sb);

    const average = questions.find((question) => question.id === "l2-gen-apc");
    assert.ok(average);
    const [income, consumption] = numbers(average.prompt);
    const [saving, apc, aps] = numbers(average.choices[0]);
    assert.equal(saving, income - consumption);
    near(apc, consumption / income);
    near(aps, saving / income);
    assert.ok(Math.abs(apc + aps - 1) < 1e-9);

    const marginal = questions.find((question) => question.id === "l2-gen-mpc");
    assert.ok(marginal);
    const [y1, c1, y2, c2] = numbers(marginal.prompt);
    const [marginalConsume, marginalSave] = numbers(marginal.choices[0]);
    near(marginalConsume, (c2 - c1) / (y2 - y1));
    near(marginalSave, 1 - marginalConsume);

    const linear = questions.find((question) => question.id === "l2-gen-linear");
    assert.ok(linear);
    const [autonomous, slope, ydLevel] = numbers(linear.prompt);
    const [lineC, lineSp, lineMps] = numbers(linear.choices[0]);
    near(lineC, autonomous + slope * ydLevel);
    near(lineSp, ydLevel - lineC);
    near(lineMps, 1 - slope);

    const slice = questions.find((question) => question.id === "l2-gen-slice");
    assert.ok(slice);
    const [sliceMpc, step] = numbers(slice.prompt);
    const [toC, toS] = numbers(slice.choices[0]);
    assert.equal(toC + toS, step);
    near(toC / step, sliceMpc);

    const over = questions.find((question) => question.id === "l2-gen-oversave");
    assert.ok(over);
    const [disposable, spent] = numbers(over.prompt);
    const [personal, negativeAps] = numbers(over.choices[0]);
    assert.equal(personal, disposable - spent);
    assert.ok(personal < 0);
    near(negativeAps, personal / disposable);
  }
});

test("shuffling choices keeps the computed answer", () => {
  const [question] = generateForLesson("national-accounts", mulberry32(3));
  const shuffled = shuffleChoices(question, mulberry32(9));
  assert.equal(shuffled.choices[shuffled.answer], question.choices[0]);
  assert.notEqual(shuffled.choices.join("|"), question.choices.join("|"));
});
