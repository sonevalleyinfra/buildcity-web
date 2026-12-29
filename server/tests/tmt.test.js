// TMT bars end to end on the API: admin sizes, vendor rates, checkout rate/discount/delivery, cancel and return.
// Rules: docs/rules.md section 6.
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { ensureOrderItemSchema } = require("../src/orderItemSchema");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const req = async (method, p, { token, body } = {}) => {
  const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};

async function schemaTests() {
  const lockErr = Object.assign(new Error("lock timeout"), { code: "55P03" });
  const fake = (columns, failures) => ({
    txs: 0,
    async $queryRawUnsafe() { return Array.from({ length: columns }, () => ({})); },
    $executeRawUnsafe: (sql) => sql,
    async $transaction() { this.txs++; if (this.txs <= failures) throw lockErr; },
  });
  const quiet = { sleep: async () => {}, log: { log() {}, error() {} } };
  let p = fake(4, 0); await ensureOrderItemSchema(p, quiet);
  ok(p.txs === 0, "schema: all columns present -> no ALTER");
  p = fake(1, 2); await ensureOrderItemSchema(p, quiet);
  ok(p.txs === 3, "schema: retries after lock timeouts", p.txs);
  p = fake(0, 99);
  ok(await ensureOrderItemSchema(p, quiet).then(() => false, () => true) && p.txs === 5, "schema: throws after 5 attempts so the server won't boot", p.txs);

  // Real database, two boots racing on missing columns
  await prisma.$executeRawUnsafe("ALTER TABLE order_items DROP COLUMN size_mm, DROP COLUMN sell_unit, DROP COLUMN weight_kg, DROP COLUMN size_ml");
  const other = new PrismaClient();
  await Promise.all([ensureOrderItemSchema(prisma, quiet), ensureOrderItemSchema(other, quiet)]);
  await other.$disconnect();
  const cols = await prisma.$queryRawUnsafe("SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'order_items' AND column_name IN ('size_mm', 'sell_unit', 'weight_kg', 'size_ml')");
  ok(cols.length === 4 && cols.every((c) => c.is_nullable === "YES"), "schema: racing boots add four nullable columns", cols);
}

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  await schemaTests();

  const login = async (phone, password) => (await req("POST", "/auth/vendor/login", { body: { phone, password } })).body.token;
  const admin = await login("9999999999", "admin123");
  const va = await login("9000000001", "vendorA123");
  const customer = jwt.sign({ sub: ids.c1, role: "CUSTOMER", phone: "8000000001", tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const steel = (await req("POST", "/categories", { token: admin, body: { name: "Steel" } })).body;

  // ---- Admin
  const sizes = [{ mm: 12, kgPerBar: 10.66, rate: 64 }, { mm: 8, kgPerBar: 4.74, rate: 68 }, { mm: 16, kgPerBar: 18.96, rate: 64 }];
  const master = (name, sellBy, over = {}) => ({ token: admin, body: { name, categoryId: steel.id, brand: name, suggestedPrice: 1, unit: "junk", customPacks: { sizeRates: { sellBy, sizes, ...over } } } });
  const kgM = await req("POST", "/master-products", master("Kg Brand", "KG"));
  ok(kgM.status === 201 && kgM.body.unit === "kg" && Number(kgM.body.suggestedPrice) === 64, "admin creates a per-kg brand; unit and price follow the sizes", kgM.body);
  const barM = await req("POST", "/master-products", master("Bar Brand", "PIECE", { sizes: [{ mm: 12, kgPerBar: 10.66, rate: 682 }] }));
  ok(barM.status === 201 && barM.body.unit === "bar", "admin creates a per-bar brand", barM.body);
  ok((await req("POST", "/master-products", master("Bad", "KG", { sizes: [] }))).status === 400, "brand without sizes rejected");
  ok((await req("POST", "/master-products", master("Bad", "KG", { sizes: [sizes[0], sizes[0]] }))).status === 400, "duplicate size rejected");

  // ---- Vendor
  const rates = (over = {}) => ({
    sizes: [{ mm: 8, rate: 66, mrp: 68 }, { mm: 12, rate: 62.5, mrp: 64 }, { mm: 16, rate: 60, mrp: 64, active: false }],
    slabs: [{ minKg: 1000, pct: 2 }], delivery: { limitKg: 1000, below: 800, above: 0 }, ...over,
  });
  const list = (token, m, sizeRates, extra = {}) => req("POST", "/vendor/listings", { token, body: { masterProductId: m.body.id, price: 1, mrp: 2, stockQty: 5000, ...extra, ...(sizeRates ? { customPacks: { sizeRates } } : {}) } });
  ok((await list(va, kgM, null)).status === 400, "listing without rates rejected (older app)");
  ok((await list(va, kgM, rates({ sizes: [{ mm: 12, rate: 70, mrp: 64 }] }))).status === 400, "rate above MRP rejected");
  ok((await list(va, kgM, rates({ sizes: [{ mm: 25, rate: 60, mrp: 64 }] }))).status === 400, "size the brand doesn't make rejected");
  const kgL = await list(va, kgM, rates());
  ok(kgL.status === 201 && Number(kgL.body.price) === 62.5 && Number(kgL.body.mrp) === 64 && kgL.body.unit === "kg" && kgL.body.approvalStatus === "PENDING_REVIEW", "vendor listing: price is the lowest rate on sale, sent price ignored", kgL.body);
  const approve = (l) => req("PATCH", `/vendor/listings/${l.body.id}/status`, { token: admin, body: { approvalStatus: "APPROVED" } });
  await approve(kgL);
  const barL = await list(va, barM, { sizes: [{ mm: 12, rate: 661, mrp: 682 }], slabs: [{ minKg: 1000, pct: 2 }], delivery: { limitKg: 1000, below: 500, above: 100 } }, { stockQty: 900 });
  await approve(barL);

  const old = await req("PATCH", `/vendor/listings/${kgL.body.id}`, { token: va, body: { price: 5, mrp: 6, stockQty: 4000, customPacks: { packs: [], bulkEnabled: false } } });
  ok(old.status === 200 && Number(old.body.price) === 62.5 && old.body.stockQty === 4000 && old.body.customPacks.sizeRates.sizes.length === 3, "older app edit changes stock only, never the rates", old.body);

  // ---- Checkout
  const stock = async (l) => (await prisma.vendorProduct.findUnique({ where: { id: l.body.id } })).stockQty;
  const buy = (items, extra = {}) => req("POST", "/orders/checkout", { token: customer, body: { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" }, ...extra } });
  const kg = (mm, quantity, extra = {}) => ({ id: kgL.body.id, sizeMm: mm, quantity, ...extra });
  const bars = (quantity) => ({ id: barL.body.id, sizeMm: 12, quantity });
  const cement = (quantity) => ({ id: ids.la, quantity });
  const money = (r) => ({ total: Number(r.body.order?.totalAmount), fee: Number(r.body.order?.deliveryFee), error: r.body.error });

  ok((await buy([{ id: kgL.body.id, name: "Kg Brand", quantity: 10 }])).status === 400, "order without a thickness refused");
  ok((await buy([kg(16, 10)])).status === 400, "switched-off thickness refused");
  ok((await buy([kg(25, 10)])).status === 400, "unknown thickness refused");
  ok((await buy([kg(12, 10.5)])).status === 400, "fractional kg refused");
  ok((await buy([kg(12, 4001)])).status === 400 && (await stock(kgL)) === 4000, "more than the stock refused, stock untouched");
  const cheat = await buy([kg(12, 100, { price: 1 })]);
  ok(cheat.status === 409 && (await stock(kgL)) === 4000, "a price other than the real one is never charged", cheat);
  ok((await buy([kg(12, 100, { price: 62.5 })], { tmtDelivery: 0 })).status === 409, "a delivery charge other than the one shown is never charged");

  const small = await buy([kg(12, 700, { price: 62.5 })], { tmtDelivery: 800 });
  ok(small.status === 201 && money(small).total === 43750 + 800 && money(small).fee === 800, "700 kg: full rate plus delivery, although far above the ₹2,000 rule", money(small));
  const it = small.body.order?.items?.[0] || {};
  ok(it.productName === "Kg Brand (12 mm)" && it.sizeMm === 12 && it.sellUnit === "KG" && it.weightKg === 700, "order line keeps thickness, unit and weight", it);
  ok((await stock(kgL)) === 3300, "stock falls by kg", await stock(kgL));

  const tonne = await buy([kg(8, 400), kg(12, 600)], { tmtDelivery: 0 });
  // 8 mm: 66 - 2% = 64.68 x 400 = 25872; 12 mm: 62.5 - 2% = 61.25 x 600 = 36750
  ok(tonne.status === 201 && money(tonne).total === 62622 && money(tonne).fee === 0, "400 kg + 600 kg = 1 tonne: 2% off and free delivery", money(tonne));
  const barOrder = await buy([bars(94)]);
  ok(money(barOrder).total === Math.round(94 * 647.78 + 100) && barOrder.body.order.items[0].weightKg === 1002.04, "94 bars weigh over 1 tonne: discount and the 'above' charge", money(barOrder));
  ok(money(await buy([bars(93)])).fee === 500, "93 bars stay under 1 tonne: 'below' charge");

  const two = await buy([kg(12, 600), bars(50)]);
  ok(two.body.orders?.length === 1 && money(two).fee === 100 && money(two).total === 37500 + 33050 + 100, "two TMT brands, one vendor: weight is shared for delivery, not for discount", money(two));

  const plain = await buy([cement(2)]);
  ok(money(plain).total === 849 && money(plain).fee === 49, "cement-only order unchanged: normal fee", money(plain));
  ok(money(await buy([cement(5)])).fee === 0, "cement-only order unchanged: free from ₹2,000");
  const mixed = await buy([cement(1), kg(12, 100)]);
  ok(money(mixed).fee === 800 && money(mixed).total === 400 + 6250 + 800, "TMT + cement from one vendor: TMT charge replaces the normal fee", money(mixed));
  const split = await buy([{ id: ids.lb, quantity: 1 }, kg(12, 100)]);
  const fees = (split.body.orders || []).map((o) => Number(o.deliveryFee)).sort((a, b) => a - b);
  ok(JSON.stringify(fees) === "[49,800]", "TMT value doesn't unlock free delivery for another vendor's cement", fees);

  // ---- Quantity limits
  await req("PATCH", `/vendor/listings/${kgL.body.id}`, { token: va, body: { stockQty: 60000 } });
  ok((await buy([kg(12, 15000)])).status === 201, "15 tonnes can be ordered");
  ok((await buy([kg(12, 50001)])).status === 400, "more than 50 tonnes in one line refused");
  ok((await buy([cement(10001)])).status === 400, "other products keep the 10,000 limit");

  // ---- Cancel and return
  const before = await stock(kgL);
  const cancel = await req("PATCH", `/orders/${small.body.order.id}/status`, { token: admin, body: { status: "CANCELLED" } });
  ok(cancel.status === 200 && (await stock(kgL)) === before + 700, "cancel puts the kg back in stock", cancel.body);
  const del = await req("PATCH", `/orders/${tonne.body.order.id}/status`, { token: admin, body: { status: "DELIVERED" } });
  const line12 = tonne.body.order.items.find((i) => i.sizeMm === 12);
  const ret = await req("POST", "/returns", { token: admin, body: { orderId: tonne.body.order.id, returnItems: [{ itemId: line12.id, quantity: 100 }], items: [{ itemId: line12.id, quantity: 100 }], returnReason: "Excess" } });
  const saved = await prisma.orderReturn.findFirst({ where: { orderId: tonne.body.order.id } });
  ok(del.status === 200 && ret.status < 300 && Number(saved?.returnAmount) === 6125, "return refunds the discounted rate that was paid (100 x ₹61.25)", { s: ret.status, b: ret.body, saved });
  ok((await stock(kgL)) === before + 800, "return puts the kg back in stock", await stock(kgL));

  // ---- Admin edits after vendors are selling
  const patch = (customPacks) => req("PATCH", `/master-products/${kgM.body.id}`, { token: admin, body: { name: "Kg Brand", suggestedPrice: 999, customPacks } });
  const flip = await patch({ sizeRates: { sellBy: "PIECE", sizes } });
  ok(flip.status === 400, "per kg / per bar is locked once vendors sell it", flip.body);
  const edit = await patch({ sizeRates: { sellBy: "KG", sizes: sizes.map((s) => ({ ...s, rate: 99 })) } });
  const live = () => prisma.vendorProduct.findUnique({ where: { id: kgL.body.id } });
  let l = await live();
  ok(edit.status === 200 && l.customPacks.sizeRates.sizes.find((s) => s.mm === 12).rate === 62.5 && Number(l.price) === 62.5, "admin rate change leaves vendor rates alone", l.customPacks);
  ok((await patch({ diameter: "12mm" })).body.customPacks?.sizeRates?.sizes?.length === 3, "an edit that doesn't mention sizes keeps them");
  await patch({ sizeRates: { sellBy: "KG", sizes: sizes.filter((s) => s.mm !== 12) } });
  l = await live();
  ok(Number(l.price) === 66 && (await buy([kg(12, 10)])).status === 400, "size removed by admin: off sale at once, headline price moves to the next size", l.price);

  // ---- Steel listing from before this feature: admin adds sizes later
  const oldM = await req("POST", "/master-products", { token: admin, body: { name: "Old Steel", categoryId: steel.id, unit: "Per Piece (12m)", suggestedPrice: 680 } });
  const oldL = await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: oldM.body.id, vendorId: ids.va, price: 680, stockQty: 100 } });
  ok((await buy([{ id: oldL.body.id, quantity: 1 }])).status === 201, "steel without sizes still sells as before");
  await req("PATCH", `/master-products/${oldM.body.id}`, { token: admin, body: { customPacks: { sizeRates: { sellBy: "KG", sizes } } } });
  ok((await buy([{ id: oldL.body.id, quantity: 1 }])).status === 400 && (await buy([{ id: oldL.body.id, sizeMm: 12, quantity: 1 }])).status === 400, "after sizes are added it can't be ordered until the vendor sets rates");
  const set = await req("PATCH", `/vendor/listings/${oldL.body.id}`, { token: va, body: { customPacks: { sizeRates: rates() } } });
  ok(set.status === 200 && (await buy([{ id: oldL.body.id, sizeMm: 12, quantity: 1 }])).status === 201, "and sells again once rates are set", set.body);

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
