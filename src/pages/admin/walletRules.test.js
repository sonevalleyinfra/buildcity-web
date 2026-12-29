import test from "node:test";
import assert from "node:assert/strict";
import { rulesDraft, rulesInWords, rulesProblems, rulesToSave } from "./walletRules.js";

const settings = {
  cashbackEnabled: true, cashbackValue: 2, minOrderForCashback: 5000, maxCashbackCap: 500,
  referralEnabled: true, referrerReward: 2, maxReferralRewardCap: 1000,
  walletRedeemEnabled: true, maxWalletUsagePercent: 10, maxWalletUsageFlat: 500, freeDeliveryMinAmount: 2000,
};
const wrong = (changes) => Object.entries(rulesProblems({ ...rulesDraft(settings), ...changes })).filter(([, text]) => text).map(([name]) => name);

test("the saved rules are fine as they are, and saving them unchanged sends the same numbers", () => {
  assert.deepEqual(wrong({}), []);
  const { freeDeliveryMinAmount, ...own } = settings;
  assert.deepEqual(rulesToSave(rulesDraft(settings)), own);
  assert.equal(freeDeliveryMinAmount, 2000);
});

test("a share is more than 0 and at most 100, an empty box is not 0", () => {
  assert.deepEqual(wrong({ cashbackValue: "150" }), ["cashbackValue"]);
  assert.deepEqual(wrong({ cashbackValue: "0", referrerReward: "" }), ["cashbackValue", "referrerReward"]);
  assert.deepEqual(wrong({ maxCashbackCap: "", minOrderForCashback: "" }), ["minOrderForCashback", "maxCashbackCap"]);
});

test("0 is no limit for what customers earn, but not for what they may use", () => {
  assert.deepEqual(wrong({ maxCashbackCap: "0", maxReferralRewardCap: "0", minOrderForCashback: "0" }), []);
  assert.deepEqual(wrong({ maxWalletUsageFlat: "0" }), ["maxWalletUsageFlat"]);
});

test("a part that is off is not checked, and its numbers are not sent", () => {
  const off = { cashbackEnabled: false, cashbackValue: "", maxCashbackCap: "abc" };
  assert.deepEqual(wrong(off), []);
  const saved = rulesToSave({ ...rulesDraft(settings), ...off });
  assert.equal(saved.cashbackEnabled, false);
  assert.ok(!("cashbackValue" in saved) && !("maxCashbackCap" in saved));
  assert.equal(saved.minOrderForCashback, 5000); // the referral reward uses it too
  assert.ok(!("minOrderForCashback" in rulesToSave({ ...rulesDraft(settings), ...off, referralEnabled: false })));
});

test("customers read the numbers that are being typed, and nothing about a part that is off or unfinished", () => {
  const words = rulesInWords({ ...rulesDraft(settings), cashbackValue: "3" });
  assert.match(words.cashback, /^3% of the material cost .* at most ₹500 per order\.$/);
  assert.match(words.use, /up to 10% of an order, at most ₹500/);
  assert.equal(rulesInWords({ ...rulesDraft(settings), cashbackValue: "" }).cashback, "");
  assert.equal(rulesInWords({ ...rulesDraft(settings), walletRedeemEnabled: false }).use, "");
  assert.deepEqual(rulesInWords({ ...rulesDraft(settings), referralEnabled: false }).referral, "");
});
