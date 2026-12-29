// Bulk packs at checkout: what is charged, which stock moves, cancel and return (issue #96).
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
  const buy = (items) => req("POST", "/orders/checkout", { token: customer, body: { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" } } });
  const stock = async (id = ids.la) => (await prisma.vendorProduct.findUnique({ where: { id } })).stockQty;
  const money = (r) => ({ s: r.status, total: Number(r.body.order?.totalAmount), fee: Number(r.body.order?.deliveryFee), error: r.body.error });
  const line = (r, i = 0) => { const it = r.body.order?.items?.[i] || {}; return [it.productName, it.quantity, Number(it.totalPrice)]; };

  // The app's cart line for a pack: id "<listing>-pack-<units>", quantity in packs, price per pack
  const pack = (units, quantity, price, label = `50 kg, Pack of ${units}`) => ({ id: `${ids.la}-pack-${units}`, productId: `${ids.la}-pack-${units}`, name: `Cement Bag (${label})`, quantity, price });
  const setPacks = (packs, bulkEnabled = true) => req("PATCH", `/vendor/listings/${ids.la}`, { token: va, body: { customPacks: { bulkEnabled, packs }, bulkEnabled } });
  const packs = [{ label: "50 kg, Pack of 5", qty: 5, price: 1862, mrp: 2000, stock: 50 }, { label: "Pack of 10", qty: 10, price: 0, mrp: 4000, stock: 50 }, { label: "Pack of 3", qty: 3, price: 1000, mrp: 1200, stock: 50 }];
  ok((await setPacks(packs)).status === 200, "vendor switches bulk packs on");

  // ---- Charging (400 a bag, 50 bags in stock)
  const one = await buy([pack(5, 1, 1862)]);
  ok(one.status === 201 && money(one).total === 1862 + 49, "1 pack of 5 is charged the vendor's pack price", money(one));
  ok(JSON.stringify(line(one)) === JSON.stringify(["Cement Bag", 5, 1862]), "the order says 5 bags, so the vendor loads 5", line(one));
  ok((await stock()) === 45, "stock falls by 5 bags, not 1", await stock());
  const two = await buy([pack(5, 2, 1862)]);
  ok(money(two).total === 3724 && money(two).fee === 0 && line(two)[1] === 10, "2 packs: 10 bags, free delivery from ₹2,000", money(two));
  ok(money(await buy([pack(10, 1, 4000)])).total === 4000, "a pack without its own price costs its bags at the normal rate");
  const mixed = await buy([pack(5, 1, 1862), pack(3, 1, 1000)]);
  ok(money(mixed).total === 2862 && mixed.body.order.items.length === 2 && (await stock()) === 17, "two pack sizes together: both prices, 8 bags out of stock", { m: money(mixed), stock: await stock() });

  // ---- Refusals leave stock alone
  const single = { id: ids.la, name: "Cement Bag", quantity: 1, price: 400 };
  const alone = await buy([single]);
  ok(alone.status === 400 && /only in packs/.test(alone.body.error), "a single bag of cement is refused while bulk rates are on", alone);
  ok((await buy([{ ...single, quantity: 10 }])).status === 400, "ten single bags are refused too: the pack of 10 has its own price");
  ok((await buy([pack(5, 1, 1862), single])).status === 400, "a single bag next to a pack is refused");
  const changed = await buy([pack(5, 1, 1700)]);
  ok(changed.status === 409 && /1,862/.test(changed.body.error), "a pack price other than the one shown is never charged", changed);
  ok((await buy([pack(7, 1, 2000)])).status === 400, "a pack size the vendor doesn't sell is refused");
  ok((await buy([pack(5, 4, 1862)])).status === 400, "4 packs need 20 bags: refused with 17 in stock");
  ok((await buy([pack(10, 1001, 4000)])).status === 400, "the 10,000 limit counts bags, not packs");
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { mrp: 420 } });
  await setPacks([{ qty: 5, price: 1862 }, { qty: 10, price: 39000 }]);
  const tooDear = await buy([pack(10, 1, 39000)]);
  ok(tooDear.status === 400 && /no longer sold/.test(tooDear.body.error), "a pack above the MRP of its bags is refused", tooDear);
  await setPacks([{ qty: 10, price: 39000 }]);
  ok(/only in packs/.test((await buy([single])).body.error), "and leaves no way to buy the cement by the bag");
  await setPacks(packs, false);
  ok((await buy([pack(5, 1, 1862)])).status === 400, "packs are refused once the vendor switches them off");
  ok((await stock()) === 17, "refused orders leave the stock alone", await stock());
  await setPacks(packs);

  // ---- Cancel and return (docs/rules.md 3.2, 3.3 and section 1)
  const cancel = await req("PATCH", `/orders/${one.body.order.id}/status`, { token: admin, body: { status: "CANCELLED" } });
  ok(cancel.status === 200 && (await stock()) === 22, "cancelling a pack of 5 puts 5 bags back", await stock());
  const giveBack = async (order, quantity) => {
    const itemId = order.body.order.items[0].id;
    const r = await req("POST", "/returns", { token: admin, body: { orderId: order.body.order.id, items: [{ itemId, quantity }], returnReason: "Excess" } });
    const saved = await prisma.orderReturn.findFirst({ where: { orderId: order.body.order.id }, orderBy: { createdAt: "desc" } });
    return { s: r.status, amount: Number(saved?.returnAmount), error: r.body.error };
  };
  const deliver = (order) => req("PATCH", `/orders/${order.body.order.id}/status`, { token: admin, body: { status: "DELIVERED" } });
  await deliver(two);
  const part = await giveBack(two, 4);
  ok(part.s < 300 && part.amount === 1489.6 && (await stock()) === 26, "4 bags returned: refunded at the pack rate that was paid (₹372.40)", part);
  const uneven = await buy([pack(3, 1, 1000)]);
  await deliver(uneven);
  const full = await giveBack(uneven, 3);
  ok(money(uneven).total === 1049 && full.amount === 1000, "₹1,000 for 3 bags: charged and refunded exactly", { m: money(uneven), full });

  await setPacks(packs, false);
  const plain = await buy([single]);
  ok(plain.status === 201 && money(plain).total === 449, "with bulk rates off a single bag is sold as before", money(plain));

  // ---- Steel sold without thicknesses: older apps add a thickness the customer never chose
  const steel = (await req("POST", "/categories", { token: admin, body: { name: "Steel" } })).body;
  const wireM = await req("POST", "/master-products", { token: admin, body: { name: "Binding Wire", categoryId: steel.id, unit: "kg", suggestedPrice: 80 } });
  const wire = (await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: wireM.body.id, vendorId: ids.va, price: 80, stockQty: 100 } })).body;
  const wireLine = { id: `${wire.id}-12mm`, name: "Binding Wire (12mm)", quantity: 10, price: 80 };
  const wired = await buy([wireLine]);
  ok(wired.status === 201 && line(wired)[0] === "Binding Wire" && money(wired).total === 849, "binding wire can be ordered", { m: money(wired), l: line(wired) });
  await req("PATCH", `/vendor/listings/${wire.id}`, { token: va, body: { customPacks: { bulkEnabled: true, packs: [{ label: "Pack of 5", qty: 5, price: 380 }] }, bulkEnabled: true } });
  ok((await buy([{ ...wireLine, id: wire.id }])).status === 201, "only cement is limited to packs: binding wire still sells single");
  await req("PATCH", `/vendor/listings/${wire.id}`, { token: va, body: { customPacks: { mmPricingEnabled: true, mmRates: { "12mm": { active: true, price: 95 } } }, mmPricingEnabled: true } });
  ok((await buy([{ ...wireLine, price: 95 }])).status === 400, "a listing priced by diameter is still refused rather than charged the wrong rate");

  // ---- A vendor disables a listing (issue #180)
  const setActive = (isActive, token = va) => req("PATCH", `/vendor/listings/${ids.la}`, { token, body: { isActive } });
  const inCatalog = async () => (await req("GET", "/public-catalog")).body.listings.some((l) => l.id === ids.la);
  const lbStock = await stock(ids.lb);
  ok((await setActive(false)).body.isActive === false && !(await inCatalog()), "a disabled product leaves the shop at once");
  const off = await buy([single]);
  ok(off.status === 400 && /not available right now/.test(off.body.error) && (await stock(ids.lb)) === lbStock, "a disabled product is refused, not swapped for another shop's product with the same name", off);
  const vb = await login("9000000002", "vendorB123");
  ok((await setActive(true, vb)).status === 403, "another vendor can't switch it");
  const again = await req("PATCH", `/vendor/listings/${ids.la}/status`, { token: admin, body: { approvalStatus: "APPROVED" } });
  ok(again.body.isActive === false, "approving it again leaves it disabled", again.body.isActive);
  const lc = await prisma.vendorProduct.create({ data: { ...(({ id, ...rest }) => rest)(await prisma.vendorProduct.findUnique({ where: { id: ids.la } })), name: "Other Cement", isActive: true } });
  const setShop = (status) => req("PATCH", `/vendors/${ids.va}/status`, { token: admin, body: { status } });
  const live = async () => (await prisma.vendorProduct.findMany({ where: { id: { in: [ids.la, lc.id] }, isActive: true } })).map((l) => l.id);
  await setShop("SUSPENDED");
  const hidden = (await req("GET", "/public-catalog")).body.listings.every((l) => l.vendorId !== ids.va);
  const refused = await buy([{ id: lc.id, name: "Other Cement", quantity: 1, price: 400 }]);
  ok(hidden && refused.status === 400, "a suspended shop's products are hidden and refused", { hidden, refused });
  await setShop("APPROVED");
  ok(JSON.stringify(await live()) === JSON.stringify([lc.id]), "a reinstated shop gets back what was live, not what the vendor disabled", await live());
  await prisma.vendor.update({ where: { id: ids.va }, data: { status: "SUSPENDED" } });
  await prisma.vendorProduct.updateMany({ where: { vendorId: ids.va }, data: { isActive: false } });
  await setShop("APPROVED");
  ok((await live()).length === 2, "a shop suspended before this change gets its approved products back", await live());

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
