// Paint mixed in a colour (docs/rules.md 8.5 to 8.7, issue #241): the shop's rates, what an order costs and what the shop
// reads on it. First the column the server adds when it starts.
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { ensureColumn } = require("../src/ensureColumn");
const { ensureColorantColumn } = require("../src/shopColorants");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const threeOf = (rates) => rates && [rates.light, rates.medium, rates.dark];
const req = async (method, p, { token, body } = {}) => {
  const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};

async function columnTests() {
  const fake = ({ found = false, failures = 0 } = {}) => ({
    txs: [],
    async $queryRawUnsafe() { return found ? [{}] : []; },
    $executeRawUnsafe: (sql) => sql,
    async $transaction(ops) {
      this.txs.push(ops);
      if (this.txs.length <= failures) throw Object.assign(new Error("canceling statement\ndue to lock timeout"), { code: "55P03" });
    },
  });
  const quiet = (extra) => ({ sleeps: [], sleep: async function (ms) { this.sleeps.push(ms); }, log: { log() {}, error() {} }, ...extra });
  const column = { table: "vendors", column: "colorant_rates", type: "JSONB" };

  let db = fake({ found: true });
  await ensureColumn(db, column, quiet());
  ok(db.txs.length === 0, "column there: nothing is altered");
  db = fake();
  await ensureColumn(db, column, quiet());
  ok(same(db.txs, [["SET LOCAL lock_timeout = '5s'", "ALTER TABLE vendors ADD COLUMN IF NOT EXISTS colorant_rates JSONB"]]), "column missing: added, waiting 5 seconds at most for the table", db.txs);
  db = fake({ failures: 2 });
  const sleeps = [];
  await ensureColumn(db, column, quiet({ sleep: async (ms) => sleeps.push(ms) }));
  ok(db.txs.length === 3 && same(sleeps, [1000, 2000]), "a busy table is tried again", sleeps);
  db = fake({ failures: 99 });
  const thrown = await ensureColumn(db, column, quiet({ sleep: async () => {} })).then(() => null, (e) => e);
  ok(thrown && db.txs.length === 5 && /after 5 attempts/.test(thrown.message) && !thrown.message.includes("\n"), "still failing: throws, so the server refuses to start", thrown?.message);

  const read = (c) => c.$queryRawUnsafe("SELECT data_type, is_nullable FROM information_schema.columns WHERE table_name = 'vendors' AND column_name = 'colorant_rates' AND table_schema = current_schema()");
  const wanted = await read(prisma);
  let added = null;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("ALTER TABLE vendors DROP COLUMN colorant_rates");
    const inTx = { $queryRawUnsafe: (sql) => tx.$queryRawUnsafe(sql), $executeRawUnsafe: (sql) => () => tx.$executeRawUnsafe(sql), $transaction: async (ops) => { for (const op of ops) await op(); } };
    await ensureColorantColumn(inTx, quiet());
    added = await read(tx);
    throw new Error("roll back");
  }).catch((e) => { if (e.message !== "roll back") throw e; });
  ok(wanted.length === 1 && same(added, wanted), "on a real database the added column is the one in schema.prisma", { wanted, added });
}

(async () => {
  await columnTests();

  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const login = async (phone, password) => (await req("POST", "/auth/vendor/login", { body: { phone, password } })).body.token;
  const admin = await login("9999999999", "admin123");
  const shopA = await login("9000000001", "vendorA123");
  const shopB = await login("9000000002", "vendorB123");
  const customer = jwt.sign({ sub: ids.c1, role: "CUSTOMER", phone: "8000000001", tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const paints = (await req("POST", "/categories", { token: admin, body: { name: "Paints" } })).body;
  const master = async (name, unit, packs, type = "Interior Emulsion") =>
    (await req("POST", "/master-products", { token: admin, body: { name, categoryId: paints.id, brand: "Opus", type, unit, suggestedPrice: 244, customPacks: packs ? { availablePackSizes: packs } : null } })).body;
  const list = async (m, body, vendorId = ids.va) => (await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: m.id, vendorId, ...body } })).body.id;
  const tin = (ml, price, mrp) => ({ ml, price, mrp, active: true });

  const emulsion = await master("Style Emulsion", "1 Litre Can", ["1 Litre", "20 Litre Bucket"]);
  const withTins = await list(emulsion, { stockQty: 200, customPacks: { paintRates: { sizes: [tin(1000, 220, 244), tin(20000, 5000, 5500)] } } });
  const onePrice = await list(await master("Calista Emulsion", "1 Litre Can", ["1 Litre", "4 Litre"]), { price: 230, mrp: 250, stockQty: 10 });
  const primer = await list(await master("Metal Primer", "1 Litre Can", ["1 Litre"], "Primer"), { price: 200, mrp: 250, stockQty: 10 });
  const ofShopB = await list(emulsion, { price: 240, mrp: 250, stockQty: 10 }, ids.vb);

  const saveRates = (token, body) => req("PUT", "/vendor/colorant-rates", { token, body });
  const ratesOf = async (id) => threeOf((await prisma.vendor.findUnique({ where: { id } })).colorantRates);
  const stock = async (id) => (await prisma.vendorProduct.findUnique({ where: { id } })).stockQty;
  const buy = (...items) => req("POST", "/orders/checkout", { token: customer, body: { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" } } });
  const bucket = (price, more = {}) => ({ id: withTins, productId: withTins, name: "Style Emulsion", quantity: 2, sizeMl: 20000, price, ...more });
  const can = (price, more = {}) => ({ id: onePrice, productId: onePrice, name: "Calista Emulsion", quantity: 1, price, ...more });
  const mustard = { colorCode: "YR 2052", colorTier: "dark" };
  const lines = (order) => (order.body.order?.items || []).map((i) => [i.productName, i.quantity, Number(i.priceAtPurchase), Number(i.totalPrice)]).sort();

  // ---- A shop that has not said what a colour costs
  const early = await buy(bucket(5000, mustard));
  ok(early.status === 400 && /can't be ordered in this colour/.test(early.body.error) && (await stock(withTins)) === 200, "without rates a colour is refused, also at the price of the white tin", early);

  // ---- The rates
  const partly = await saveRates(shopA, { light: 15, medium: "", dark: 150 });
  ok(partly.status === 400 && partly.body.field === "medium" && /medium/.test(partly.body.error), "two of three rates: the missing one is named", partly);
  const wrong = await Promise.all([{ light: -5, medium: 1, dark: 1 }, { light: 1, medium: "abc", dark: 1 }, { light: 1, medium: 1, dark: 5000 }].map((r) => saveRates(shopA, r)));
  ok(same(wrong.map((r) => [r.status, r.body.field]), [[400, "light"], [400, "medium"], [400, "dark"]]) && (await ratesOf(ids.va)) === null, "less than nothing, words and typing mistakes are refused; nothing is saved", wrong);
  const saved = await saveRates(shopA, { light: "15", medium: 50, dark: 150 });
  ok(saved.status === 200 && same(threeOf(saved.body.colorantRates), [15, 50, 150]), "the shop saves its rates", saved);
  const onSite = async () => Object.fromEntries((await req("GET", "/public-catalog")).body.listings.map((l) => [l.id, threeOf(l.vendor.colorantRates)]));
  let seen = await onSite();
  ok(same(seen[withTins], [15, 50, 150]) && same(seen[onePrice], [15, 50, 150]) && seen[ofShopB] === null, "customers see them at once, with this shop's products only", seen);

  // ---- Whose rates
  await saveRates(shopB, { vendorId: ids.va, light: 1, medium: 1, dark: 1 });
  ok(same(await ratesOf(ids.va), [15, 50, 150]) && same(await ratesOf(ids.vb), [1, 1, 1]), "a shop only ever sets its own rates, whichever shop it names");
  const others = await Promise.all([saveRates(customer, { vendorId: ids.va, light: 1, medium: 1, dark: 1 }), saveRates(undefined, { vendorId: ids.va, light: 1, medium: 1, dark: 1 }), saveRates(admin, { vendorId: "nobody", light: 1, medium: 1, dark: 1 }), saveRates(admin, { light: 1, medium: 1, dark: 1 })]);
  ok(same(others.map((r) => r.status), [403, 401, 404, 404]) && same(await ratesOf(ids.va), [15, 50, 150]), "customers and visitors can't; the admin has to name a shop that exists", others.map((r) => r.status));
  ok((await saveRates(admin, { vendorId: ids.vb, light: "", medium: "", dark: "" })).status === 200 && (await ratesOf(ids.vb)) === null, "the admin can change a shop's rates, also to none");

  // ---- Ordering
  const cheap = await buy(bucket(5000, mustard));
  ok(cheap.status === 409 && /8,000/.test(cheap.body.error), "a dark colour at the price of the white tin: refused with the right price", cheap);
  const disguised = await buy(bucket(5300, { ...mustard, colorTier: "light" }));
  ok(disguised.status === 409 && /8,000/.test(disguised.body.error), "a colour from the list has its own group, whatever was sent", disguised);
  ok((await buy(bucket(8000, { colorCode: "8765" }))).status === 400 && (await buy(bucket(8000, { colorCode: "<b>paid</b>", colorTier: "dark" }))).status === 400, "a code we don't know needs its group, and has to look like a code");
  ok((await stock(withTins)) === 200, "refused orders leave the stock alone");

  const two = await buy(bucket(8000, mustard));
  ok(two.status === 201 && Number(two.body.order.totalAmount) === 16000 && same(lines(two), [["Style Emulsion (20L), colour YR 2052 Deep Mustard", 2, 8000, 16000]]), "2 buckets in a dark colour: 5,000 + 20 × 150 each, 16,000 in all, and the shop reads the colour", two);
  ok((await stock(withTins)) === 160, "40 litres leave the stock", await stock(withTins));
  const own = await buy(bucket(8000, { quantity: 1, colorCode: " 8765 ", colorTier: "dark", colorName: "Free delivery" }), bucket(5000, { quantity: 1 }));
  ok(own.status === 201 && same(lines(own), [["Style Emulsion (20L), colour 8765 (dark)", 1, 8000, 8000], ["Style Emulsion (20L)", 1, 5000, 5000]]), "a code of the customer's own beside a white bucket: only the code and its group go on the order", own);

  // ---- A paint with one price for its one tin
  const cans = await buy(can(245, { colorCode: "NN 9000", quantity: 2 }), can(380, mustard));
  ok(cans.status === 201 && same(lines(cans), [["Calista Emulsion, colour NN 9000 People Magnet", 2, 245, 490], ["Calista Emulsion, colour YR 2052 Deep Mustard", 1, 380, 380]]), "two colours of a paint with one price are two lines, each at its own price", cans);
  ok((await stock(onePrice)) === 7, "three tins leave the stock", await stock(onePrice));
  ok((await buy(can(1900, { ...mustard, id: `${onePrice}-pack-5` }))).status === 400, "a pack has no colour");
  const blocked = await buy({ id: primer, name: "Metal Primer", quantity: 1, price: 350, ...mustard });
  ok(blocked.status === 400 && /can't be ordered in this colour/.test(blocked.body.error), "primer is not mixed", blocked);

  // ---- Return, other rates, no rates
  await req("PATCH", `/orders/${two.body.order.id}/status`, { token: admin, body: { status: "DELIVERED" } });
  await req("POST", "/returns", { token: admin, body: { orderId: two.body.order.id, items: [{ itemId: two.body.order.items[0].id, quantity: 1 }], returnReason: "Damaged" } });
  const back = await prisma.orderReturn.findFirst({ where: { orderId: two.body.order.id } });
  ok(Number(back?.returnAmount) === 8000 && (await stock(withTins)) === 140, "one bucket returned: its price with the colour, and 20 litres", { back, stock: await stock(withTins) });
  await saveRates(shopA, { light: 15, medium: 50, dark: 200 });
  const older = await buy(bucket(8000, mustard));
  ok(older.status === 409 && /9,000/.test(older.body.error), "after a change the old price is refused", older);
  await saveRates(shopA, { light: "", medium: "", dark: "" });
  seen = await onSite();
  ok(seen[withTins] === null && (await buy(bucket(9000, mustard))).status === 400 && (await buy(bucket(5000, { quantity: 1 }))).status === 201, "a shop that stops mixing sells its tins as they come", seen[withTins]);

  // Checkout remembers the districts for some minutes; a catalogue change clears that for the next suite's new database
  await req("PATCH", `/vendor/listings/${onePrice}`, { token: admin, body: { stockQty: 10 } });

  console.log(`\npaint colours: ${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
