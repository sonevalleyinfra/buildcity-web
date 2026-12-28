// The admin's wallet rules while they are being changed: amounts as typed text, switches as true or false.
// The rules themselves are in docs/rules.md 2 and are applied by the server (server/src/orderStatus.js, checkout).
import { walletTerms } from "../../utils/walletTerms.js";

const PARTS = {
  cashbackEnabled: { percent: "cashbackValue", most: "maxCashbackCap" },
  referralEnabled: { percent: "referrerReward", most: "maxReferralRewardCap" },
  walletRedeemEnabled: { percent: "maxWalletUsagePercent", most: "maxWalletUsageFlat" },
};
const text = (value) => String(Number(value) || 0);
const amount = (typed) => (String(typed).trim() === "" ? NaN : Number(typed));

export const rulesDraft = (settings) => ({
  minOrderForCashback: text(settings.minOrderForCashback),
  ...Object.fromEntries(Object.entries(PARTS).flatMap(([flag, { percent, most }]) => [[flag, settings[flag] !== false], [percent, text(settings[percent])], [most, text(settings[most])]])),
});

/** { field: what is wrong with it }. A part that is switched off isn't checked: its fields aren't on the screen. */
export function rulesProblems(draft) {
  const problems = {};
  const earns = draft.cashbackEnabled || draft.referralEnabled;
  if (earns) problems.minOrderForCashback = amount(draft.minOrderForCashback) >= 0 ? "" : "Enter an amount. 0 if every order counts.";
  for (const [flag, { percent, most }] of Object.entries(PARTS)) {
    if (!draft[flag]) continue;
    const share = amount(draft[percent]);
    problems[percent] = !(share > 0) ? "Enter more than 0, or switch this off." : share > 100 ? "This can't be more than 100%." : "";
    // For cashback and the reward 0 means "no limit"; for paying with the wallet it would mean that nothing can be used
    if (flag === "walletRedeemEnabled") problems[most] = amount(draft[most]) > 0 ? "" : "Enter more than ₹0, or switch this off.";
    else problems[most] = amount(draft[most]) >= 0 ? "" : "Enter an amount. 0 for no limit.";
  }
  return problems;
}

/** What is saved: the switches, and the amounts of the parts that are on. The server keeps what isn't sent. */
export const rulesToSave = (draft) => ({
  ...(draft.cashbackEnabled || draft.referralEnabled ? { minOrderForCashback: amount(draft.minOrderForCashback) } : {}),
  ...Object.fromEntries(Object.entries(PARTS).flatMap(([flag, { percent, most }]) => [[flag, draft[flag]], ...(draft[flag] ? [[percent, amount(draft[percent])], [most, amount(draft[most])]] : [])])),
});

/** What customers will read: { cashback, use, referral, referralLimits }, "" for a part that is off or not finished */
export function rulesInWords(draft) {
  const problems = rulesProblems(draft);
  const isFine = (flag) => draft[flag] && !problems[PARTS[flag].percent] && !problems[PARTS[flag].most] && !(flag !== "walletRedeemEnabled" && problems.minOrderForCashback);
  const words = walletTerms({ ...draft, cashbackType: "PERCENTAGE", referralRewardType: "PERCENTAGE" });
  return {
    cashback: isFine("cashbackEnabled") ? words.cashback : "",
    use: isFine("walletRedeemEnabled") ? words.use : "",
    referral: isFine("referralEnabled") ? words.referral : "",
    referralLimits: isFine("referralEnabled") ? words.referralLimits : "",
  };
}
