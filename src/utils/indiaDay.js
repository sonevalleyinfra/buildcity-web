// A day in India as YYYY-MM-DD, `daysFromNow` days from today. Coupon dates are compared with it.
export const indiaDay = (daysFromNow = 0, now = Date.now()) =>
  new Date(now + 5.5 * 60 * 60 * 1000 + daysFromNow * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "24 Dec 2026" for such a day */
export const dayText = (day) => {
  const [year, month, date] = String(day).split("-").map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
};
