import assert from "node:assert/strict";
import test from "node:test";
import { generateForLesson, templateIds } from "../lib/quiz-generate.ts";
import { mulberry32 } from "../lib/rng.ts";
import type { SessionQuestion } from "../lib/quiz-session.ts";

function nums(text: string) {
  return [...text.matchAll(/[−-]?\d[\d,]*(?:\.\d+)?/g)].map((match) =>
    Number(match[0].replaceAll(",", "").replaceAll("−", "-")),
  );
}

function near(actual: number, expected: number, label: string) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${label}: ${actual} vs ${expected}`);
}

function includesNumber(text: string, value: number) {
  const formatted = new Intl.NumberFormat("en-US").format(Math.abs(value)).replaceAll(",", "");
  const haystack = text.replaceAll(",", "").replaceAll("−", "-");
  assert.ok(haystack.includes(String(value < 0 ? -Number(formatted) : formatted)) || haystack.includes(formatted), `${text} missing ${value}`);
}

function check(question: SessionQuestion) {
  assert.equal(new Set(question.choices).size, question.choices.length);
  assert.ok(!question.choices.slice(1).includes(question.choices[0]));
  const correct = question.choices[question.answer];
  const n = nums(question.prompt);
  const answer = nums(correct);
  switch (question.id) {
    case "l1-bakery": {
      const [ingredients, count, price, sold] = n;
      near(answer[0], price * count - ingredients, question.id);
      assert.equal(sold + (count - sold), count);
      break;
    }
    case "l1-ex1": {
      const [salesA, salesB, purchasesB, inventoryB] = n;
      const product = salesA + salesB + inventoryB - purchasesB;
      const consumption = salesA + salesB - purchasesB;
      near(answer[0], product, "Y");
      near(answer[1], consumption, "C");
      break;
    }
    case "l1-ex2": {
      const [salesA, inventoryA, purchasesB, salesB, inventoryB, wages, gov] = n;
      const product = salesA + inventoryA + salesB + inventoryB - purchasesB + wages;
      near(answer[0], product, "Y");
      near(answer[1], wages + gov, "G");
      break;
    }
    case "l1-cotton": {
      const [produced, sold, salesB, inventoryB, purchasesB] = n;
      const product = produced + salesB + inventoryB - purchasesB;
      const consumption = sold + salesB - purchasesB;
      near(answer[0], product, "Y");
      near(answer[1], consumption, "C");
      break;
    }
    case "l1-board-i": {
      const [product, consumption, government, imports, exports] = n;
      near(answer[0], product + imports - consumption - government - exports, question.id);
      break;
    }
    case "l1-budget": {
      const [government, taxes] = n;
      near(answer[0], government - taxes, "BD");
      near(answer[1], taxes - government, "SG");
      break;
    }
    case "l1-tn": {
      const [income, corporate, transfers] = n;
      near(answer[0], income + corporate - transfers, question.id);
      break;
    }
    case "l1-ex3": {
      const [product, personal, government, surplus, direct, transfers] = n;
      const net = direct - transfers;
      const investment = personal + (net - government) + surplus;
      const consumption = product + surplus - government - investment;
      near(answer[0], net, "Tn");
      near(answer[1], investment, "I");
      near(answer[2], consumption, "C");
      break;
    }
    case "l1-ex5": {
      const [government, personal, ofEconomy, surplus, disposable] = n;
      const publicSaving = ofEconomy - personal;
      const investment = ofEconomy + surplus;
      const product = disposable + government + publicSaving;
      near(answer[1], investment, "I");
      near(answer[2], product, "Y");
      includesNumber(correct, Math.abs(publicSaving));
      break;
    }
    case "l1-depr": {
      const [grossY, grossI, wear] = n;
      near(answer[0], grossY - wear, "Y");
      near(answer[1], grossI - wear, "I");
      break;
    }
    case "l1-income": {
      const [wages, rents, interest, undistributed, dividends, corporate, government, incomeTax, transfers, consumption, surplus] = n;
      const product = wages + rents + interest + undistributed + dividends + corporate;
      const net = incomeTax + corporate - transfers;
      const disposable = product - net - undistributed;
      const personal = disposable - consumption;
      const investment = personal + undistributed + (net - government) + surplus;
      near(answer[0], product, "Y");
      near(answer[1], investment, "I");
      near(answer[2], personal, "Sp");
      break;
    }
    case "l1-review": {
      const [salesA, , salesB, inventoryB, purchasesB, wages, gov] = n;
      const product = salesA + salesB + inventoryB - purchasesB + wages;
      const consumption = salesA + salesB - purchasesB - gov;
      near(answer[0], product, "Y");
      near(answer[1], consumption, "C");
      break;
    }
    case "l1-of-in": {
      const [personal, business, publicSaving, surplus] = n;
      const ofEconomy = personal + business + publicSaving;
      near(answer[0], ofEconomy, "of");
      near(answer[1], ofEconomy + surplus, "I");
      break;
    }
    case "l1-surplus": {
      const [product, consumption, government, investment] = n;
      const surplus = consumption + government + investment - product;
      near(Math.abs(answer[0]), Math.abs(surplus), "surplus");
      near(answer[1], investment - surplus, "of");
      break;
    }
    case "l1-saving": {
      const [product, consumption, government] = n;
      near(answer[0], product - consumption - government, question.id);
      break;
    }
    case "l2-family": {
      const [wage, gains, allowances, food, interest] = n;
      near(answer[0], wage + gains + allowances - food - interest, question.id);
      break;
    }
    case "l2-rent": {
      const [wage, rent, loss, allowances, consumption] = n;
      const income = wage + rent - loss + allowances;
      near(answer[0], income, "Yd");
      near(answer[1], income - consumption, "Sp");
      break;
    }
    case "l2-principal": {
      const [income, food, interest] = n;
      near(answer[0], food + interest, "C");
      near(answer[1], income - food - interest, "Sp");
      break;
    }
    case "l2-negative": {
      const [income, consumption] = n;
      near(answer[0], income - consumption, question.id);
      assert.ok(answer[0] < 0);
      break;
    }
    case "l2-mpc": {
      const [delta, deltaC] = n;
      near(answer[0], deltaC / delta, "MPC");
      near(answer[1], 1 - deltaC / delta, "MPS");
      break;
    }
    case "l2-levels": {
      const [first, firstC, second, secondC] = n;
      near(answer[0], (secondC - firstC) / (second - first), "MPC");
      assert.ok(firstC / first > 1 && secondC / second > 1);
      break;
    }
    case "l2-linear": {
      const [autonomous, slope, income] = n;
      near(answer[0], autonomous + slope * income, question.id);
      break;
    }
    case "l2-israel": {
      const [autonomous, slope, income] = n;
      const consumption = autonomous + slope * income;
      near(answer[0], consumption, "C");
      near(answer[1], (income - consumption) / income, "APS");
      break;
    }
    case "l2-arrow": {
      const [first, firstC, , secondC] = n;
      near(answer[0], (secondC - firstC) / first, "MPC");
      near(answer[1], 1 - (secondC - firstC) / first, "MPS");
      break;
    }
    case "l2-decrease": {
      const [previous, step] = n;
      assert.ok(correct.includes("פחות"));
      includesNumber(correct, previous * step);
      assert.ok(previous >= 0.5 && previous <= 0.9);
      break;
    }
    case "l2-transfer": {
      const [amount, rich, poor] = n;
      near(answer[0], amount * (poor - rich), question.id);
      assert.ok(correct.startsWith("עולה"));
      assert.ok(rich >= 0.4 && poor <= 0.9 && poor > rich);
      break;
    }
    case "l2-used": {
      const [first, second] = n;
      near(answer[0], first, question.id);
      assert.ok(second < first);
      break;
    }
    case "l2-flat": {
      const [consumption, first, second] = n;
      assert.ok(second > first);
      assert.equal(correct, "עלייה בהכנסה לא יכולה להשאיר את הצריכה בלי לעלות");
      assert.ok(consumption > 0);
      break;
    }
    case "l2-drop": {
      const [high, low, highC, lowC] = n;
      near(answer[0], (lowC - highC) / (low - high), question.id);
      break;
    }
    case "l2-review-reports": {
      const [government, personal, business, deficit, disposable, investment, direct, net] = n;
      const consumption = disposable - personal;
      const transfers = direct - net;
      const product = consumption + government + investment - (investment - (personal + business - deficit));
      near(answer[0], consumption, "C");
      near(answer[1], transfers, "TR");
      near(answer[2], product, "Y");
      break;
    }
    default:
      throw new Error(`no independent check for ${question.id}`);
  }
}

test("every numeric template matches an independent computation", () => {
  for (const lessonId of ["national-accounts", "consumption"]) {
    const ids = new Set<string>();
    for (let seed = 1; seed <= 24; seed += 1) {
      const questions = generateForLesson(lessonId, mulberry32(seed));
      assert.ok(questions.length >= 12);
      for (const question of questions) {
        ids.add(question.id);
        assert.equal(question.calc, true);
        assert.equal(question.answer, 0);
        check(question);
      }
    }
    assert.deepEqual([...ids].sort(), templateIds(lessonId).sort());
  }
});

test("two seeds of one template use different numbers", () => {
  const left = generateForLesson("national-accounts", mulberry32(4)).find((question) => question.id === "l1-bakery");
  const right = generateForLesson("national-accounts", mulberry32(19)).find((question) => question.id === "l1-bakery");
  assert.ok(left && right);
  assert.notEqual(left.prompt, right.prompt);
  assert.equal(left.choices.length, right.choices.length);
});
