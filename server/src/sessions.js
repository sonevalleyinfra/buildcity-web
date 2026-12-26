// Is a staff (ADMIN / DR / VENDOR) token still valid? A password reset, suspension or deletion raises the user's
// tokenVersion, which ends the sessions from before it. Customer tokens are not checked here.
const { isActiveStatus } = require("./staff");

const STAFF = ["ADMIN", "DR", "VENDOR"];
const MAX_ENTRIES = 1000;
// While the database can't be reached, a session seen within this time keeps working
const MAX_STALE_MS = 10 * 60 * 1000;

// Tokens and rows from before versions existed count as version 1
const versionOf = (v) => Number(v) || 1;

function isCurrent(user, auth) {
  return !!user && isActiveStatus(user.status) && user.role === auth.role && versionOf(user.tokenVersion) === versionOf(auth.tokenVersion);
}

function createSessionGuard(prisma, { ttlMs = 30000, now = Date.now, log = console } = {}) {
  const cache = new Map(); // key -> { user, at }
  let loading = new Map(); // key -> promise

  function load(key, auth) {
    if (loading.has(key)) return loading.get(key);
    const batch = loading;
    const promise = (async () => {
      const select = { role: true, status: true, tokenVersion: true };
      let user = await prisma.user.findUnique({ where: { id: String(auth.userId) }, select });
      // Same fallback as /users/me, for old tokens that carry a shop or DR id
      if (!user && auth.phone) user = await prisma.user.findUnique({ where: { phone: auth.phone }, select });
      if (batch === loading) {
        if (cache.size >= MAX_ENTRIES) cache.clear();
        cache.set(key, { user, at: now() });
      }
      return user;
    })().finally(() => batch.delete(key));
    batch.set(key, promise);
    return promise;
  }

  // "ok" | "expired" | "unavailable" (the database could not answer: never treat that as a logout)
  async function check(auth) {
    if (!STAFF.includes(auth.role)) return "ok";
    const key = `${auth.userId}|${auth.phone || ""}`;
    const seen = cache.get(key);
    // Only a match is trusted from the cache: after a new login the cached version may be the old one
    if (seen && now() - seen.at < ttlMs && isCurrent(seen.user, auth)) return "ok";
    try {
      return isCurrent(await load(key, auth), auth) ? "ok" : "expired";
    } catch (err) {
      log.error("[auth] session check failed:", (err && err.message) || err);
      return seen && now() - seen.at < MAX_STALE_MS && isCurrent(seen.user, auth) ? "ok" : "unavailable";
    }
  }

  return {
    check,
    clear() {
      cache.clear();
      loading = new Map(); // a lookup from before the change must not be cached
    },
  };
}

module.exports = { createSessionGuard, isCurrent };
