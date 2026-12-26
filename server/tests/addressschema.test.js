// ensureAddressSchema: adds addresses.archived_at at boot (prod never runs `prisma db push`). Unit table with a fake
// prisma, then the real statement against the test database inside a transaction that is rolled back.
const { PrismaClient } = require("@prisma/client");
const { ensureAddressSchema } = require("../src/orderAddress");
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };

function fakePrisma({ hasColumn = false, failures = 0 } = {}) {
  return {
    checks: 0,
    txs: [],
    async $queryRawUnsafe() { this.checks++; return hasColumn ? [{}] : []; },
    $executeRawUnsafe(sql) { return sql; },
    async $transaction(ops) {
      this.txs.push(ops);
      if (this.txs.length <= failures) throw Object.assign(new Error("canceling statement\ndue to lock timeout"), { code: "55P03" });
    },
  };
}
function options(extra = {}) {
  const seen = { sleeps: [], errors: [] };
  return { seen, opts: { sleep: async (ms) => { seen.sleeps.push(ms); }, log: { log() {}, error: (m) => seen.errors.push(m) }, ...extra } };
}

(async () => {
  let p = fakePrisma({ hasColumn: true });
  await ensureAddressSchema(p, options().opts);
  ok(p.checks === 1 && p.txs.length === 0, "column present: one check, no ALTER");

  p = fakePrisma();
  await ensureAddressSchema(p, options().opts);
  ok(p.txs.length === 1 && p.txs[0][0] === "SET LOCAL lock_timeout = '5s'" && /^ALTER TABLE addresses ADD COLUMN IF NOT EXISTS archived_at/.test(p.txs[0][1]), "column missing: lock timeout, then ADD COLUMN", p.txs);

  p = fakePrisma({ failures: 2 });
  let o = options();
  await ensureAddressSchema(p, o.opts);
  ok(p.txs.length === 3 && JSON.stringify(o.seen.sleeps) === "[1000,2000]", "a busy table is tried again", o.seen);

  p = fakePrisma({ failures: 99 });
  o = options();
  const thrown = await ensureAddressSchema(p, o.opts).then(() => null, (e) => e);
  ok(thrown && p.txs.length === 5 && /after 5 attempts/.test(thrown.message) && !thrown.message.includes("\n"), "still failing: throws, so the server refuses to start", thrown && thrown.message);

  p = fakePrisma();
  await ensureAddressSchema(p, options({ shouldStop: () => true }).opts);
  ok(p.checks === 0, "shutting down: does nothing");

  const db = new PrismaClient();
  const column = (c) => c.$queryRawUnsafe("SELECT data_type, is_nullable FROM information_schema.columns WHERE table_name = 'addresses' AND column_name = 'archived_at' AND table_schema = current_schema()");
  const wanted = await column(db);
  let added = null, again = null;
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("ALTER TABLE addresses DROP COLUMN archived_at");
    const inTx = { $queryRawUnsafe: (sql) => tx.$queryRawUnsafe(sql), $executeRawUnsafe: (sql) => () => tx.$executeRawUnsafe(sql), $transaction: async (ops) => { for (const op of ops) await op(); } };
    await ensureAddressSchema(inTx, options().opts);
    added = await column(tx);
    await ensureAddressSchema(inTx, options().opts);
    again = await column(tx);
    throw new Error("roll back");
  }).catch((e) => { if (e.message !== "roll back") throw e; });
  ok(wanted.length === 1 && JSON.stringify(added) === JSON.stringify(wanted) && JSON.stringify(again) === JSON.stringify(wanted), "on a real database the added column is the one in schema.prisma", { wanted, added });
  await db.$disconnect();

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
