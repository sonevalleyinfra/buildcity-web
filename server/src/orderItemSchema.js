// Size columns on order_items: TMT thickness, selling unit and weight of the line, and the tin size of a paint in ml.
// NULL on every other and older row.
// Same boot contract as ensureNotificationSchema: prod does not run `prisma db push`, so the columns self-provision here;
// throws after bounded retries so the caller refuses to boot and the platform keeps the old container.
const ORDER_ITEM_SCHEMA_DELAYS_MS = [1000, 2000, 4000, 8000];

const COUNT_COLUMNS_SQL =
  "SELECT attname FROM pg_attribute WHERE attrelid = to_regclass('order_items') AND attname IN ('size_mm', 'sell_unit', 'weight_kg', 'size_ml') AND NOT attisdropped";

// Nullable without a default: no table rewrite, so the lock is held only for a moment
const ADD_COLUMNS_SQL =
  "ALTER TABLE order_items ADD COLUMN IF NOT EXISTS size_mm DOUBLE PRECISION, ADD COLUMN IF NOT EXISTS sell_unit TEXT, ADD COLUMN IF NOT EXISTS weight_kg DOUBLE PRECISION, ADD COLUMN IF NOT EXISTS size_ml INTEGER";

const oneLine = (e) => String((e && e.message) || e).replace(/\s+/g, " ").trim();

async function ensureOrderItemSchema(prisma, opts = {}) {
  const delaysMs = opts.delaysMs || ORDER_ITEM_SCHEMA_DELAYS_MS;
  const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const log = opts.log || console;
  const shouldStop = opts.shouldStop || (() => false);
  const max = delaysMs.length + 1;
  let lastError = null;
  for (let i = 1; i <= max; i++) {
    if (shouldStop()) return;
    try {
      const cols = await prisma.$queryRawUnsafe(COUNT_COLUMNS_SQL);
      if (Array.isArray(cols) && cols.length === 4) return;
      await prisma.$transaction([
        prisma.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'"),
        prisma.$executeRawUnsafe(ADD_COLUMNS_SQL),
      ]);
      log.log("[orders] ensured order_items.size_mm, sell_unit, weight_kg, size_ml");
      return;
    } catch (e) {
      lastError = e;
      log.error(`[orders] ensure schema attempt ${i}/${max} failed: ${(e && e.code) || ""} ${oneLine(e)}`);
      if (i < max) {
        if (shouldStop()) return;
        await sleep(delaysMs[i - 1]);
      }
    }
  }
  throw new Error(`order_items size columns are missing and could not be added after ${max} attempts: ${oneLine(lastError)}`, { cause: lastError });
}

module.exports = { ensureOrderItemSchema };
