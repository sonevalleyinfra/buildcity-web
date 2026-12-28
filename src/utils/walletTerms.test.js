import { test } from "node:test";
import assert from "node:assert/strict";
import { walletTerms } from "./walletTerms.js";

const settings = {
  cashbackEnabled: true, cashbackType: "PERCENTAGE", cashbackValue: 2, minOrderForCashback: 5000, maxCashbackCap: 500,
  referralEnabled: true, referralRewardType: "PERCENTAGE", referrerReward: 2, maxReferralRewardCap: 1000,
  walletRedeemEnabled: true, maxWalletUsagePercent: 10, maxWalletUsageFlat: 500,
};

test("the rules say the numbers the admin has set", () => {
  assert.deepEqual(walletTerms(settings), {
    cashback: "2% of the material cost comes back to your wallet after delivery, for orders with ₹5,000 or more of material, at most ₹500 per order.",
    use: "Use it at checkout: up to 10% of an order, at most ₹500.",
    referral: "A friend signs up with this code. Each time an order of theirs is delivered, 2% of the material cost comes to your wallet.",
    referralLimits: "For orders with ₹5,000 or more of material, at most ₹1,000 per order.",
  });
});

test("fixed amounts have no limit per order, and no minimum is not mentioned", () => {
  const flat = walletTerms({ ...settings, cashbackType: "FLAT", cashbackValue: 50, referralRewardType: "FLAT", referrerReward: 100, minOrderForCashback: 0 });
  assert.equal(flat.cashback, "₹50 comes back to your wallet after delivery.");
  assert.match(flat.referral, /delivered, ₹100 comes to your wallet\.$/);
  assert.equal(flat.referralLimits, "");
});

test("nothing is promised that is switched off or not known yet", () => {
  assert.deepEqual(walletTerms(null), { cashback: "", use: "", referral: "", referralLimits: "" });
  const off = walletTerms({ ...settings, cashbackEnabled: false, referralEnabled: false, walletRedeemEnabled: false });
  assert.deepEqual(off, { cashback: "", use: "", referral: "", referralLimits: "" });
  assert.equal(walletTerms({ ...settings, cashbackValue: 0 }).cashback, "");
});
