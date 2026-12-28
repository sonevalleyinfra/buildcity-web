// Paints with a price for each tin: what is saved, charged and taken from stock (docs/rules.md section 8, issue #215).
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };
const req = async (method, p, { token, body } = {}) => {
  const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const login = async (phone, password) => (await req("POST", "/auth/vendor/login", { body: { phone, password } })).body.token;
  const admin = await login("9999999999", "admin123");
  const va = await login("9000000001", "vendorA123");
  const customer = jwt.sign({ sub: ids.c1, role: "CUSTOMER", phone: "8000000001", tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const paints = (await req("POST", "/categories", { token: admin, body: { name: "Paints" } })).body;
  const master = (await req("POST", "/master-products", { token: admin, body: { name: "Style Emulsion", categoryId: paints.id, brand: "Opus", unit: "1 Litre Can", suggestedPrice: 244, customPacks: { availablePackSizes: ["4 Litre", "10 Litre", "20 Litre Bucket"] } } })).body;
  const tin = (ml, price, mrp, active = true) => ({ ml, price, mrp, active });
  const rates = [tin(1000, 220, 244), tin(4000, 860, 940), tin(20000, 4000, 4400, false)];
  const list = (body) => req("POST", "/vendor/listings", { token: admin, body: { masterProductId: master.id, vendorId: ids.va, ...body } });

  // ---- Listing
  ok((await list({ stockQty: 50, customPacks: { paintRates: { sizes: [tin(5000, 100, 120)] } } })).status === 400, "a tin the paint doesn't come in is refused");
  ok((await list({ stockQty: 50, customPacks: { paintRates: { sizes: [tin(1000, 250, 244)] } } })).status === 400, "a price above the MRP is refused");
  const made = await list({ price: 1, stockQty: 50, customPacks: { paintRates: { sizes: rates } } });
  const id = made.body.id;
  ok(made.status === 201 && Number(made.body.price) === 220 && Number(made.body.mrp) === 244, "the listing's price follows its cheapest tin, not the price sent", made);
  ok(Array.isArray(made.body.customPacks.availablePackSizes), "the paint's pack sizes stay on the listing");
  const patch = (body, token = va) => req("PATCH", `/vendor/listings/${id}`, { token, body });
  const saved = async () => prisma.vendorProduct.findUnique({ where: { id } });
  const stock = async () => (await saved()).stockQty;

  ok((await patch({ price: 100 })).status === 400 && Number((await saved()).price) === 220, "an older app can't set one price over the tins");
  ok((await patch({ stockQty: 60, customPacks: { bulkEnabled: false, packs: [] } })).status === 200 && (await saved()).customPacks.paintRates.sizes.length === 3 && (await stock()) === 60, "an older app's save keeps the tin prices");
  await req("PATCH", `/master-products/${master.id}`, { token: admin, body: { suggestedPrice: 300, customPacks: { availablePackSizes: ["4 Litre", "20 Litre Bucket"] } } });
  ok((await saved()).customPacks.paintRates.sizes.length === 3 && Number((await saved()).price) === 220, "an admin edit never changes the shop's tin prices");

  // ---- Ordering
  const buy = (items) => req("POST", "/orders/checkout", { token: customer, body: { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" } } });
  const line = (sizeMl, quantity, price) => ({ id, productId: id, name: "Style Emulsion", quantity, price, sizeMl });
  const none = await buy([line(undefined, 1, 220)]);
  ok(none.status === 400 && /choose a tin size/.test(none.body.error), "an order without a tin size is refused", none);
  ok((await buy([line(20000, 1, 4000)])).status === 400, "a tin the shop switched off is refused");
  ok((await buy([line(10000, 1, 2000)])).status === 400, "a tin without a price is refused");
  const stale = await buy([line(4000, 1, 220)]);
  ok(stale.status === 409 && /860/.test(stale.body.error), "a 4 litre tin is never sold at the 1 litre price", stale);
  const many = await buy([line(4000, 16, 860)]);
  ok(many.status === 400 && /60 L/.test(many.body.error), "16 tins of 4 litres need 64 litres: refused with 60", many);
  ok((await buy([line(4000, 10, 860), line(1000, 21, 220)])).status === 400, "all tin sizes share the same litres");
  ok((await stock()) === 60, "refused orders leave the stock alone");

  const both = await buy([line(4000, 3, 860), line(1000, 2, 220)]);
  const items = both.body.order?.items || [];
  ok(both.status === 201 && Number(both.body.order.totalAmount) === 3020, "3 × 860 + 2 × 220, free delivery from ₹2,000", both);
  ok(JSON.stringify(items.map((i) => [i.productName, i.quantity, i.sizeMl]).sort()) === JSON.stringify([["Style Emulsion (1L)", 2, 1000], ["Style Emulsion (4L)", 3, 4000]]), "the order names each tin and counts tins", items);
  ok((await stock()) === 46, "stock falls by 14 litres", await stock());

  // ---- Return and cancel
  const setStatus = (order, status) => req("PATCH", `/orders/${order.body.order.id}/status`, { token: admin, body: { status } });
  await setStatus(both, "DELIVERED");
  const four = items.find((i) => i.sizeMl === 4000);
  const back = await req("POST", "/returns", { token: admin, body: { orderId: both.body.order.id, items: [{ itemId: four.id, quantity: 2 }], returnReason: "Excess" } });
  const record = await prisma.orderReturn.findFirst({ where: { orderId: both.body.order.id } });
  ok(back.status < 300 && Number(record.returnAmount) === 1720 && (await stock()) === 54, "2 tins of 4 litres returned: ₹1,720 and 8 litres back", { back, stock: await stock() });
  const second = await buy([line(4000, 2, 860)]);
  await setStatus(second, "CANCELLED");
  ok(second.status === 201 && (await stock()) === 54, "a cancelled order puts its litres back", await stock());

  // ---- Tins under a litre
  const enamel = (await req("POST", "/master-products", { token: admin, body: { name: "Gloss Enamel", categoryId: paints.id, unit: "500 ml", suggestedPrice: 150, customPacks: { availablePackSizes: ["500 ml", "1 Litre"] } } })).body;
  const small = (await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: enamel.id, vendorId: ids.va, stockQty: 10, customPacks: { paintRates: { sizes: [tin(500, 140, 150)] } } } })).body;
  const smallStock = async () => (await prisma.vendorProduct.findUnique({ where: { id: small.id } })).stockQty;
  const three = await buy([{ id: small.id, name: "Gloss Enamel", quantity: 3, price: 140, sizeMl: 500 }]);
  ok(three.status === 201 && (await smallStock()) === 8, "3 tins of 500 ml take 2 litres", await smallStock());
  await setStatus(three, "DELIVERED");
  for (let n = 0; n < 3; n++) await req("POST", "/returns", { token: admin, body: { orderId: three.body.order.id, items: [{ itemId: three.body.order.items[0].id, quantity: 1 }], returnReason: "Excess" } });
  ok((await smallStock()) === 10, "returned one at a time, exactly 2 litres come back", await smallStock());

  // ---- Paint without tin prices sells as before
  const plain = (await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: master.id, vendorId: ids.vb, price: 230, mrp: 244, stockQty: 10 } })).body;
  const old = await buy([{ id: plain.id, name: "Style Emulsion", quantity: 2, price: 230 }]);
  ok(old.status === 201 && old.body.order.items[0].productName === "Style Emulsion" && old.body.order.items[0].sizeMl === null, "a paint with one price is ordered as before", old);
  ok((await buy([{ id: plain.id, name: "Style Emulsion", quantity: 1, price: 230, sizeMl: 4000 }])).status === 400, "a tin size is refused where the shop has none");

  // Checkout remembers the districts for some minutes; a catalogue change clears that for the next suite's new database
  await req("PATCH", `/vendor/listings/${plain.id}`, { token: admin, body: { stockQty: 10 } });

  console.log(`\npaint: ${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})();
