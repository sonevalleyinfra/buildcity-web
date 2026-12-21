// Marts: settings per material (docs/rules.md 6.7). A mart that is switched off has no minimum.

// Every mart there is, as it stands until the admin changes it. The table only holds what the admin has saved.
const MART_DEFAULTS = [{ slug: "tmt", isActive: false, minQty: 500 }];

// Same boot contract as ensureOrderItemSchema: prod does not run `prisma db push`, so the table self-provisions here;
// throws after bounded retries so the caller refuses to boot and the platform keeps the old container.
const MART_SCHEMA_DELAYS_MS = [1000, 2000, 4000, 8000];
const MAX_MART_MIN_QTY = 50000;

// Checked first: a database user without create rights can still boot once the table is there.
// "public." because that is where Prisma reads it (its default schema), whatever the search_path says.
const TABLE_EXISTS_SQL = "SELECT to_regclass('public.marts') IS NOT NULL AS found";

const CREATE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS public.marts (
  slug TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  min_qty INTEGER NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT marts_pkey PRIMARY KEY (slug)
)`;

const oneLine = (e) => String((e && e.message) || e).replace(/\s+/g, " ").trim();

async function ensureMartSchema(prisma, opts = {}) {
  const delaysMs = opts.delaysMs || MART_SCHEMA_DELAYS_MS;
  const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const log = opts.log || console;
  const shouldStop = opts.shouldStop || (() => false);
  const max = delaysMs.length + 1;
  let lastError = null;
  for (let i = 1; i <= max; i++) {
    if (shouldStop()) return;
    try {
      const [{ found }] = await prisma.$queryRawUnsafe(TABLE_EXISTS_SQL);
      if (found) return;
      await prisma.$transaction([
        prisma.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'"),
        prisma.$executeRawUnsafe(CREATE_TABLE_SQL),
      ]);
      log.log("[marts] created the marts table");
      return;
    } catch (e) {
      // Two boots creating the table at once: the loser may get a unique violation and finds the table on the next try
      lastError = e;
      log.error(`[marts] ensure schema attempt ${i}/${max} failed: ${(e && e.code) || ""} ${oneLine(e)}`);
      if (i < max) {
        if (shouldStop()) return;
        await sleep(delaysMs[i - 1]);
      }
    }
  }
  throw new Error(`marts table is missing and could not be created after ${max} attempts: ${oneLine(lastError)}`, { cause: lastError });
}

async function listMarts(prisma) {
  const saved = await prisma.mart.findMany();
  return MART_DEFAULTS.map((mart) => saved.find((row) => row.slug === mart.slug) || mart);
}

// Saves an admin edit. Returns null for a mart that doesn't exist.
async function saveMart(prisma, slug, value) {
  const mart = MART_DEFAULTS.find((m) => m.slug === slug);
  if (!mart) return null;
  return prisma.mart.upsert({ where: { slug }, update: value, create: { ...mart, ...value } });
}

// vendors: { [vendorId]: { kg } } from priceTmtLines. Returns the shops whose part of the order is too small.
function tmtShortfalls(vendors, mart) {
  if (!mart || !mart.isActive) return [];
  return Object.entries(vendors)
    .filter(([, v]) => v.kg < mart.minQty)
    .map(([vendorId, v]) => ({ vendorId, kg: v.kg, addKg: Math.ceil(mart.minQty - v.kg) }));
}

// Admin edit. Returns { value } with only the fields that were sent, or { error } with a message for the form.
function validateMartUpdate(body) {
  const { isActive, minQty } = body || {};
  const value = {};
  if (isActive !== undefined) {
    if (typeof isActive !== "boolean") return { error: "Choose whether the mart is on or off." };
    value.isActive = isActive;
  }
  if (minQty !== undefined) {
    if (!Number.isInteger(minQty) || minQty < 1 || minQty > MAX_MART_MIN_QTY) {
      return { error: `The minimum order must be a whole number from 1 to ${MAX_MART_MIN_QTY.toLocaleString("en-IN")}.` };
    }
    value.minQty = minQty;
  }
  return Object.keys(value).length > 0 ? { value } : { error: "Nothing to update." };
}

module.exports = { ensureMartSchema, listMarts, saveMart, tmtShortfalls, validateMartUpdate };
