// The wallet's rules in the customer's words. Every number comes from the admin's wallet settings.
import { rupees } from "./priceDisplay.js";

const share = (type, value) => (type === "FLAT" ? `₹${rupees(value)}` : `${Number(value)}% of the material cost`);
const limits = (minimum, most) =>
  [Number(minimum) > 0 && `for orders with ₹${rupees(minimum)} or more of material`, Number(most) > 0 && `at most ₹${rupees(most)} per order`].filter(Boolean).join(", ");
const sentence = (text) => (text ? `${text[0].toUpperCase()}${text.slice(1)}.` : "");

/**
 * { cashback, use, referral, referralLimits } of the settings that /api/v1/wallet sends. Each is "" when it is switched off.
 */
export function walletTerms(settings) {
  if (!settings) return { cashback: "", use: "", referral: "", referralLimits: "" };
  const cashbackOn = settings.cashbackEnabled && Number(settings.cashbackValue) > 0;
  const referralOn = settings.referralEnabled && Number(settings.referrerReward) > 0;
  const cashbackLimits = limits(settings.minOrderForCashback, settings.cashbackType === "FLAT" ? 0 : settings.maxCashbackCap);
  return {
    cashback: cashbackOn ? `${share(settings.cashbackType, settings.cashbackValue)} comes back to your wallet after delivery${cashbackLimits ? `, ${cashbackLimits}` : ""}.` : "",
    use: settings.walletRedeemEnabled === false ? "" : `Use it at checkout: up to ${Number(settings.maxWalletUsagePercent ?? 10)}% of an order, at most ₹${rupees(settings.maxWalletUsageFlat ?? 500)}.`,
    referral: referralOn ? `A friend signs up with this code. Each time an order of theirs is delivered, ${share(settings.referralRewardType, settings.referrerReward)} comes to your wallet.` : "",
    referralLimits: referralOn ? sentence(limits(settings.minOrderForCashback, settings.referralRewardType === "FLAT" ? 0 : settings.maxReferralRewardCap)) : "",
  };
}
