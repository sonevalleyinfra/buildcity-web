// Rate limits. Website and app traffic reaches this API through Vercel, so req.ip is usually a Vercel address shared by
// many customers (and mobile networks share addresses too). Forwarded-for headers can be forged by direct callers, so
// they are not used. Per-IP limits are therefore only a high backstop; the real limits are per phone or per account,
// plus one cap on all SMS sent per hour.
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { normalizePhone } = require("./otp");

const HOUR_MS = 60 * 60 * 1000;
const QUARTER_MS = 15 * 60 * 1000;

function envLimit(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

const limiter = (options) => rateLimit({ standardHeaders: true, legacyHeaders: false, validate: false, ...options });
const phoneOf = (req) => normalizePhone(req.body?.phone);
// One IPv6 customer has a whole range of addresses, so the range is counted
const addressOf = (req) => ipKeyGenerator(String(req.ip));
// A request without a full phone number is refused by the route itself, so it must not use up a shared limit
const noPhone = (req) => phoneOf(req).length !== 10;

const otpRequestLimiter = limiter({
  windowMs: HOUR_MS,
  max: 5,
  keyGenerator: (req) => `otp-req:${phoneOf(req)}`,
  skip: noPhone,
  message: { error: "Too many OTP requests. Please try again after an hour." },
});

const otpRequestIpLimiter = limiter({
  windowMs: HOUR_MS,
  max: envLimit("OTP_IP_HOURLY_MAX", 1000),
  keyGenerator: addressOf,
  message: { error: "Too many OTP requests. Please try again after an hour." },
});

const otpVerifyLimiter = limiter({
  windowMs: QUARTER_MS,
  max: 10,
  keyGenerator: (req) => `otp-ver:${phoneOf(req)}`,
  skip: noPhone,
  message: { error: "Too many attempts. Please try again later." },
});

// Partner registration and password reset. A form mistake (400) never reaches the OTP check, so it doesn't count.
const partnerOtpLimiter = limiter({
  windowMs: QUARTER_MS,
  max: 10,
  keyGenerator: (req) => `partner-otp:${phoneOf(req)}`,
  skip: noPhone,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (req, res) => res.statusCode === 400,
  message: { error: "Too many attempts. Please try again after 15 minutes." },
});

const partnerOtpIpLimiter = limiter({
  windowMs: QUARTER_MS,
  max: 300,
  keyGenerator: addressOf,
  message: { error: "Too many attempts. Please try again after 15 minutes." },
});

// Brute-force protection for Partner (Admin / DR / Vendor) password login
const partnerLoginLimiter = limiter({
  windowMs: QUARTER_MS,
  max: 10,
  keyGenerator: (req) => `${addressOf(req)}|${phoneOf(req)}`,
  skipSuccessfulRequests: true,
  message: { error: "Too many login attempts. Please try again after 15 minutes." },
});
// The same from one address with many numbers. High, because all shops can come from one address (see above).
const partnerLoginIpLimiter = limiter({
  windowMs: QUARTER_MS,
  max: 300,
  keyGenerator: addressOf,
  skipSuccessfulRequests: true,
  message: { error: "Too many login attempts. Please try again after 15 minutes." },
});

// Goes after requireAuth
const reviewLimiter = limiter({
  windowMs: HOUR_MS,
  max: 10,
  keyGenerator: (req) => `review:${req.auth.userId}`,
  message: { error: "Too many reviews in a short time. Please try again after an hour." },
});

// Orders placed by one customer. A try that is refused, say because a price has changed, doesn't count.
const createCheckoutLimiter = (max) => limiter({
  windowMs: HOUR_MS,
  max,
  keyGenerator: (req) => `checkout:${req.auth.userId}`,
  skipFailedRequests: true,
  message: { error: "That is a lot of orders in one hour. Please call or WhatsApp us, and we will help you with the rest." },
});
const checkoutLimiter = createCheckoutLimiter(envLimit("CHECKOUT_HOURLY_MAX", 20));
// Orders of one customer that no shop has accepted yet
const MAX_WAITING_ORDERS = envLimit("MAX_WAITING_ORDERS", 25);

// "Something is wrong with this answer". A visitor's address is shared by many people.
const assistantReportLimiter = limiter({
  windowMs: HOUR_MS,
  max: 20,
  keyGenerator: (req) => `report:${req.auth?.userId || req.ip}`,
  message: { error: "Too many reports in a short time. Please call or WhatsApp us." },
});

// Counts every SMS this server sends in an hour. take() is false once the cap is reached.
// Numbers without an account can use only a part of it, so nobody can lock out the customers and shops who have one.
const SHARE_FOR_NEW_NUMBERS = 0.8;
function createSmsCap({ max, now = Date.now, log = console }) {
  let startedAt = now();
  let sent = 0;
  let refused = 0;
  return {
    take({ isNew = false } = {}) {
      if (now() - startedAt >= HOUR_MS) {
        startedAt = now();
        sent = 0;
        refused = 0;
      }
      const limit = isNew ? Math.floor(max * SHARE_FOR_NEW_NUMBERS) : max;
      if (sent >= limit) {
        refused++;
        if (refused === 1 || refused % 50 === 0) {
          log.error(`[SMS ALERT] Hourly cap of ${limit} SMS reached${isNew ? " for new numbers" : ""}: OTPs are NOT being sent (${refused} refused). Raise SMS_HOURLY_CAP if this is real traffic.`);
        }
        return false;
      }
      sent++;
      if (sent === Math.ceil(max * 0.8)) log.error(`[SMS ALERT] ${sent} SMS sent this hour, the cap is ${max} (SMS_HOURLY_CAP)`);
      return true;
    },
  };
}
const smsCap = createSmsCap({ max: envLimit("SMS_HOURLY_CAP", 1500) });

module.exports = {
  otpRequestLimiter,
  otpRequestIpLimiter,
  otpVerifyLimiter,
  partnerOtpLimiter,
  partnerOtpIpLimiter,
  partnerLoginLimiter,
  partnerLoginIpLimiter,
  reviewLimiter,
  createCheckoutLimiter,
  checkoutLimiter,
  MAX_WAITING_ORDERS,
  assistantReportLimiter,
  createSmsCap,
  smsCap,
};
