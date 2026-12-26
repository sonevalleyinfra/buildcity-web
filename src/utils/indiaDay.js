// A day in India as YYYY-MM-DD, `daysFromNow` days from today. Coupon dates are compared with it.
export const indiaDay = (daysFromNow = 0, now = Date.now()) =>
  new Date(now + 5.5 * 60 * 60 * 1000 + daysFromNow * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
