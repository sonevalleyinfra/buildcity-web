// Adds a nullable column when the server starts. Prod does not run `prisma db push`, so new columns self-provision here.
// It throws after bounded retries, so the caller refuses to boot and the platform keeps the old container.
const DELAYS_MS = [1000, 2000, 4000, 8000];

const oneLine = (e) => String((e && e.message) || e).replace(/\s+/g, " ").trim();

async function ensureColumn(prisma, { table, column, type }, opts = {}) {
  const delaysMs = opts.delaysMs || DELAYS_MS;
  const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const log = opts.log || console;
  const shouldStop = opts.shouldStop || (() => false);
  const max = delaysMs.length + 1;
  let lastError = null;
  for (let i = 1; i <= max; i++) {
    if (shouldStop()) return;
    try {
      const found = await prisma.$queryRawUnsafe(`SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('${table}') AND attname = '${column}' AND NOT attisdropped`);
      if (Array.isArray(found) && found.length > 0) return;
      // Nullable without a default: no table rewrite, so the lock is held only for a moment
      await prisma.$transaction([
        prisma.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'"),
        prisma.$executeRawUnsafe(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${type}`),
      ]);
      log.log(`[boot] added ${table}.${column}`);
      return;
    } catch (e) {
      lastError = e;
      log.error(`[boot] adding ${table}.${column}, attempt ${i}/${max} failed: ${(e && e.code) || ""} ${oneLine(e)}`);
      if (i < max) {
        if (shouldStop()) return;
        await sleep(delaysMs[i - 1]);
      }
    }
  }
  throw new Error(`${table}.${column} is missing and could not be added after ${max} attempts: ${oneLine(lastError)}`, { cause: lastError });
}

module.exports = { ensureColumn };
