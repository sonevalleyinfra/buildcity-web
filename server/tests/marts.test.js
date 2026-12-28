// Marts: boot schema, admin settings and the minimum TMT order at checkout. Rules: docs/rules.md 6.7.
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { ensureMartSchema, listMarts, saveMart, tmtShortfalls, validateMartUpdate } = require("../src/marts");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const req = async (method, p, { token, body } = {}) => {
  const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};

function unitTests() {
  const on = { isActive: true, minQty: 500 };
  ok(tmtShortfalls({ a: { kg: 10 } }, null).length === 0 && tmtShortfalls({ a: { kg: 10 } }, { ...on, isActive: false }).length === 0, "no mart, or mart off: no minimum");
  ok(tmtShortfalls({ a: { kg: 500 } }, on).length === 0 && tmtShortfalls({}, on).length === 0, "exactly the minimum, or no TMT: fine");
  const short = tmtShortfalls({ a: { kg: 499.5 }, b: { kg: 800 }, c: { kg: 20 } }, on);
  ok(JSON.stringify(short.map((s) => [s.vendorId, s.addKg])) === '[["a",1],["c",480]]', "each shop is measured alone, missing kg rounds up", short);
  ok([{}, { minQty: 0 }, { minQty: 1.5 }, { minQty: "500" }, { minQty: 50001 }, { minQty: null }, { isActive: "yes" }].every((b) => validateMartUpdate(b).error), "bad settings rejected");
}

async function schemaTests() {
  const quiet = { sleep: async () => {}, log: { log() {}, error() {} } };
  const failing = { txs: 0, $executeRawUnsafe: (sql) => sql, $queryRawUnsafe: async () => [{ found: false }], async $transaction() { this.txs++; throw new Error("lock timeout"); } };
  ok(await ensureMartSchema(failing, quiet).then(() => false, () => true) && failing.txs === 5, "schema: throws after 5 attempts so the server won't boot", failing.txs);

  const present = { $queryRawUnsafe: async () => [{ found: true }] }; // any write would throw: no such method
  ok(await ensureMartSchema(present, quiet).then(() => true, () => false), "schema: nothing is written when the table is there (a restricted user can boot)");

  // Real database, two boots racing on a missing table
  await prisma.$executeRawUnsafe("DROP TABLE marts");
  const other = new PrismaClient();
  await Promise.all([ensureMartSchema(prisma, quiet), ensureMartSchema(other, quiet)]);
  await other.$disconnect();
  const fresh = await listMarts(prisma);
  ok(fresh.length === 1 && fresh[0].slug === "tmt" && fresh[0].minQty === 500 && fresh[0].isActive === false, "schema: racing boots both succeed; TMT starts at 500 kg and off", fresh);
  await saveMart(prisma, "tmt", { minQty: 700 });
  await ensureMartSchema(prisma, quiet);
  const [kept] = await listMarts(prisma);
  ok(kept.minQty === 700 && kept.isActive === false, "schema: a later boot keeps the admin's minimum", kept);
  await prisma.mart.deleteMany();
}

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  unitTests();
  await schemaTests();

  const login = async (phone, password) => (await req("POST", "/auth/vendor/login", { body: { phone, password } })).body.token;
  const admin = await login("9999999999", "admin123");
  const va = await login("9000000001", "vendorA123");
  const customer = jwt.sign({ sub: ids.c1, role: "CUSTOMER", phone: "8000000001", tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const steel = (await req("POST", "/categories", { token: admin, body: { name: "Steel" } })).body;
  const brand = async (name, sellBy, rate, vendorId) => {
    const m = await req("POST", "/master-products", { token: admin, body: { name, categoryId: steel.id, brand: name, suggestedPrice: 1, customPacks: { sizeRates: { sellBy, sizes: [{ mm: 12, kgPerBar: 10.66, rate }] } } } });
    const l = await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: m.body.id, vendorId, price: 1, stockQty: 9000, customPacks: { sizeRates: { sizes: [{ mm: 12, rate, mrp: rate }], slabs: [], delivery: { limitKg: 1000, below: 600, above: 0 } } } } });
    await req("PATCH", `/vendor/listings/${l.body.id}/status`, { token: admin, body: { approvalStatus: "APPROVED" } });
    return (quantity) => ({ id: l.body.id, sizeMm: 12, quantity });
  };
  const alpha = await brand("Alpha", "KG", 60, ids.va);
  const beta = await brand("Beta", "KG", 65, ids.va);
  const bars = await brand("Bars", "PIECE", 700, ids.va);
  const elsewhere = await brand("Elsewhere", "KG", 60, ids.vb);
  const buy = (items) => req("POST", "/orders/checkout", { token: customer, body: { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" } } });
  const setMart = (body, token = admin, slug = "tmt") => req("PATCH", `/marts/${slug}`, { token, body });
  const published = async () => (await req("GET", "/public-catalog")).body.marts?.find((m) => m.slug === "tmt");

  // ---- Switched off: nothing changes
  ok((await published())?.isActive === false, "catalogue says the mart is off");
  ok((await buy([alpha(10)])).status === 201, "mart off: 10 kg can be ordered");

  // ---- Settings
  ok((await setMart({ isActive: true }, va)).status === 403 && (await setMart({ isActive: true }, customer)).status === 403 && (await setMart({ isActive: true }, null)).status === 401, "only the admin can change a mart");
  ok((await setMart({ minQty: 0 })).status === 400, "bad minimum refused");
  ok((await setMart({ isActive: true }, admin, "nope")).status === 404, "unknown mart refused");
  const on = await setMart({ isActive: true });
  ok(on.status === 200 && on.body.isActive === true && on.body.minQty === 500, "admin switches TMT on, minimum untouched", on.body);
  const live = await published();
  ok(live?.isActive === true && live.minQty === 500, "the catalogue shows it at once, not after its cache expires", live);

  // ---- A failed read doesn't take the shop down
  const clearCache = () => req("POST", "/categories", { token: admin, body: { name: `Cache ${Date.now()}` } });
  await prisma.$executeRawUnsafe("ALTER TABLE marts RENAME TO marts_away");
  let whileAway;
  try {
    await clearCache();
    whileAway = await req("GET", "/public-catalog");
  } finally {
    await prisma.$executeRawUnsafe("ALTER TABLE marts_away RENAME TO marts");
  }
  await clearCache();
  ok(whileAway.status === 200 && whileAway.body.marts.some((m) => m.slug === "tmt" && m.isActive && m.minQty === 500) && (await published())?.isActive === true, "a failed marts read serves the last complete catalogue, minimum order included", whileAway.body.marts);

  // ---- Checkout
  const orders = () => prisma.order.count();
  const before = await orders();
  const short = await buy([alpha(499)]);
  ok(short.status === 400 && /start at 500 kg/.test(short.body.error) && /add 1 kg more/.test(short.body.error) && (await orders()) === before, "499 kg refused, nothing saved", short.body);
  ok((await buy([alpha(500)])).status === 201, "500 kg accepted");
  const mix = await buy([alpha(200), beta(300)]);
  ok(mix.status === 201 && mix.body.orders.length === 1 && Number(mix.body.order.deliveryFee) === 600 && Number(mix.body.order.totalAmount) === 12000 + 19500 + 600, "200 kg + 300 kg of two brands: one order, one delivery charge", mix.body.error || mix.body.order?.totalAmount);
  ok((await buy([bars(46)])).status === 400 && (await buy([bars(47)])).status === 201, "bars count by weight: 46 are 490.36 kg, 47 are 501.02 kg");
  const two = await buy([alpha(500), elsewhere(100)]);
  ok(two.status === 400 && /add 400 kg more/.test(two.body.error), "another shop's part must reach the minimum by itself", two.body);
  ok((await buy([{ id: ids.la, quantity: 1 }])).status === 201, "cement alone has no TMT minimum");
  const mixed = await buy([{ id: ids.la, quantity: 2 }, alpha(100)]);
  ok(mixed.status === 400 && /add 400 kg more/.test(mixed.body.error), "other goods don't count towards it", mixed.body);
  await setMart({ minQty: 100 });
  ok((await buy([alpha(100)])).status === 201 && (await buy([alpha(99)])).status === 400, "a new minimum applies to the next order");

  await setMart({ isActive: false, minQty: 500 });
  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
