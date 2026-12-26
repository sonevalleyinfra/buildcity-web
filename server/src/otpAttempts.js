// The one place that checks an OTP: used by customer login, partner registration and the partner password reset.
const { OTP_MAX_ATTEMPTS, otpMatches } = require("./otp");

// An older code still works after a new one is requested (SMS can arrive late), up to this many codes
const MAX_LIVE_CODES = 3;

// Returns the matching OTP row, or null. An attempt is taken from every live code BEFORE comparing,
// so guesses sent at the same moment can't get past OTP_MAX_ATTEMPTS.
async function checkOtp(db, phone10, code) {
  const now = new Date();
  const live = { attempts: { lt: OTP_MAX_ATTEMPTS }, expiresAt: { gte: now } };
  const rows = await db.oTPVerification.findMany({
    where: { phone: phone10, ...live },
    orderBy: { createdAt: "desc" },
    take: MAX_LIVE_CODES,
    select: { id: true, otp: true },
  });
  let match = null;
  for (const row of rows) {
    const slot = await db.oTPVerification.updateMany({ where: { id: row.id, ...live }, data: { attempts: { increment: 1 } } });
    if (slot.count === 1 && !match && otpMatches(row, phone10, code, Date.now())) match = row;
  }
  return match;
}

// One-time use: false when another request already used this code. Pass a transaction client to use the code
// up only if the rest of the work succeeds.
async function consumeOtp(db, row, phone10) {
  const used = await db.oTPVerification.deleteMany({ where: { id: row.id } });
  if (used.count !== 1) return false;
  await db.oTPVerification.deleteMany({ where: { phone: phone10 } });
  return true;
}

// Saves a new code; earlier ones stay valid until they expire or run out of attempts
function saveOtp(prisma, phone10, otpHash, expiresAt) {
  return prisma.$transaction([
    prisma.oTPVerification.deleteMany({
      where: { phone: phone10, OR: [{ expiresAt: { lt: new Date() } }, { attempts: { gte: OTP_MAX_ATTEMPTS } }] },
    }),
    prisma.oTPVerification.create({ data: { phone: phone10, otp: otpHash, expiresAt, attempts: 0 } }),
  ]);
}

module.exports = { checkOtp, consumeOtp, saveOtp };
