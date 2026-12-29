// Sand and gitti (loose materials sold by the CFT) end to end on the API: admin setup, vendor rates,
// checkout minimum/discount/delivery, stock, cancel and return. Rules: docs/rules.md section 7.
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
  const stone = (await req("POST", "/categories", { token: admin, body: { name: "Sand & Gitti" } })).body;
  const steel = (await req("POST", "/categories", { token: admin, body: { name: "Steel" } })).body;

  // ---- Admin
  const master = (name, sizeRates) => req("POST", "/master-products", { token: admin, body: { name, categoryId: stone.id, suggestedPrice: 1, unit: "junk", customPacks: { sizeRates } } });
  const gittiSizes = [{ mm: 20, rate: 60 }, { mm: 10, rate: 62 }, { mm: 40, rate: 55 }];
  const gittiM = await master("Dala Gitti", { sellBy: "CFT", minQty: 50, sizes: gittiSizes });
  ok(gittiM.status === 201 && gittiM.body.unit === "CFT" && Number(gittiM.body.suggestedPrice) === 55, "admin creates gitti by the CFT; unit and price follow the sizes", gittiM.body);
  const sandM = await master("Sone Sand", { sellBy: "CFT", minQty: 50, sizes: [{ mm: 1, rate: 48 }] });
  ok(sandM.status === 201 && sandM.body.customPacks.sizeRates.sizes.length === 1, "admin creates sand with one rate and no sizes", sandM.body);
  ok((await master("Bad", { sellBy: "CFT", sizes: [{ mm: 1, rate: 48 }, { mm: 20, rate: 60 }] })).status === 400, "one rate and sizes together rejected");
  ok((await master("Bad", { sellBy: "CFT", minQty: 0, sizes: gittiSizes })).status === 400, "lowest minimum of 0 rejected");

  // ---- Vendor
  const gittiRates = (over = {}) => ({
    sizes: [{ mm: 10, rate: 60, mrp: 90 }, { mm: 20, rate: 58 }, { mm: 40, rate: 54, active: false }],
    slabs: [{ minKg: 400, pct: 5 }], delivery: { limitKg: 100, below: 500, above: 0 }, minQty: 100, ...over,
  });
  const sandRates = { sizes: [{ mm: 1, rate: 45 }], slabs: [], delivery: { limitKg: 200, below: 800, above: 300 }, minQty: 100 };
  const list = (m, sizeRates) => req("POST", "/vendor/listings", { token: va, body: { masterProductId: m.body.id, price: 1, mrp: 2, stockQty: 5, customPacks: { sizeRates } } });
  ok((await list(gittiM, gittiRates({ minQty: undefined }))).status === 400, "listing without a minimum order rejected");
  ok((await list(gittiM, gittiRates({ minQty: 49 }))).status === 400, "minimum below the admin's lowest rejected");
  const gittiL = await list(gittiM, gittiRates());
  ok(
    gittiL.status === 201 && Number(gittiL.body.price) === 58 && Number(gittiL.body.mrp) === 58 && gittiL.body.unit === "CFT" && gittiL.body.stockQty === 10000,
    "vendor listing: price is the lowest rate on sale, no MRP above it, stock not counted", gittiL.body
  );
  const sandL = await list(sandM, sandRates);
  const approve = (l) => req("PATCH", `/vendor/listings/${l.body.id}/status`, { token: admin, body: { approvalStatus: "APPROVED" } });
  await approve(gittiL);
  await approve(sandL);
  const stock = async (l) => (await prisma.vendorProduct.findUnique({ where: { id: l.body.id } })).stockQty;
  const edit = await req("PATCH", `/vendor/listings/${gittiL.body.id}`, { token: va, body: { stockQty: 0, price: 5 } });
  ok(edit.status === 200 && (await stock(gittiL)) === 10000 && Number(edit.body.price) === 58, "an edit can't set a stock count or a price outside the rates", edit.body);

  // ---- Checkout
  const buy = (items, extra = {}) => req("POST", "/orders/checkout", { token: customer, body: { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" }, ...extra } });
  const gitti = (mm, quantity, extra = {}) => ({ id: gittiL.body.id, sizeMm: mm, quantity, ...extra });
  const sand = (quantity, extra = {}) => ({ id: sandL.body.id, quantity, ...extra });
  const cement = (quantity) => ({ id: ids.la, quantity });
  const money = (r) => ({ total: Number(r.body.order?.totalAmount), fee: Number(r.body.order?.deliveryFee), error: r.body.error });

  const short = await buy([gitti(10, 59), gitti(20, 40)]);
  ok(short.status === 400 && /starts at 100 CFT. You have 99 CFT: add 1 CFT more/.test(short.body.error), "99 CFT refused: below the vendor's minimum", short.body);
  ok((await buy([gitti(40, 100)])).status === 400, "switched-off size refused");
  ok((await buy([gitti(25, 100)])).status === 400, "unknown size refused");
  ok((await buy([{ id: gittiL.body.id, quantity: 100 }])).status === 400, "gitti without a size refused");
  ok((await buy([gitti(20, 100.5)])).status === 400, "fractional CFT refused");
  ok((await buy([gitti(20, 10001)])).status === 400, "more than 10,000 CFT in one line refused");
  const cheat = await buy([gitti(20, 100, { price: 1 })]);
  ok(cheat.status === 409 && /^Rates have changed/.test(cheat.body.error), "a rate other than the real one is never charged", cheat.body);
  ok((await buy([gitti(20, 60, { price: 58 }), gitti(10, 39)], { tmtDelivery: 0 })).status === 400, "minimum is checked before anything is charged");
  ok((await buy([sand(100, { price: 45 })], { tmtDelivery: 0 })).status === 409, "a delivery charge other than the one shown is never charged");

  const mixedSizes = await buy([gitti(10, 60, { price: 60 }), gitti(20, 40, { price: 58 })], { tmtDelivery: 0 });
  ok(mixedSizes.status === 201 && money(mixedSizes).total === 3600 + 2320 && money(mixedSizes).fee === 0, "60 + 40 CFT of one gitti: reaches the minimum and the free-delivery limit", money(mixedSizes));
  const it = mixedSizes.body.order?.items?.find((i) => i.sizeMm === 20) || {};
  ok(it.productName === "Dala Gitti (20 mm)" && it.sellUnit === "CFT" && it.quantity === 40 && it.weightKg === null, "order line keeps size and unit, and no weight", it);
  ok((await stock(gittiL)) === 10000, "stock is not counted");

  const sandOnly = await buy([sand(100, { price: 45 })], { tmtDelivery: 800 });
  ok(sandOnly.status === 201 && money(sandOnly).total === 4500 + 800 && money(sandOnly).fee === 800, "100 CFT of sand: delivery by the vendor's rule, although far above the ₹2,000 offer", money(sandOnly));
  ok(sandOnly.body.order.items[0].productName === "Sone Sand", "a material without sizes keeps its plain name", sandOnly.body.order?.items);

  const bulk = await buy([gitti(20, 400)]);
  ok(money(bulk).total === 22040 && money(bulk).fee === 0, "400 CFT: 5% bulk discount (58 -> 55.10)", money(bulk));

  const both = await buy([gitti(20, 100), sand(100)]);
  // 200 CFT together: the gitti rule gives free, the sand rule gives 300; the higher charge applies
  ok(both.body.orders?.length === 1 && money(both).fee === 300 && money(both).total === 5800 + 4500 + 300, "sand + gitti from one shop: delivery quantity is shared, the higher charge applies", money(both));

  const withCement = await buy([cement(1), sand(100)]);
  ok(money(withCement).fee === 800 && money(withCement).total === 400 + 4500 + 800, "sand + cement from one shop: the sand charge replaces the normal fee", money(withCement));
  const split = await buy([{ id: ids.lb, quantity: 1 }, sand(100)]);
  const fees = (split.body.orders || []).map((o) => Number(o.deliveryFee)).sort((a, b) => a - b);
  ok(JSON.stringify(fees) === "[49,800]", "sand value doesn't unlock free delivery for another shop's cement", fees);
  ok(money(await buy([cement(2)])).fee === 49, "cement-only order unchanged: normal fee");

  // ---- With TMT from the same shop: separate vehicles, both charges
  const tmtM = await req("POST", "/master-products", { token: admin, body: { name: "Kg Brand", categoryId: steel.id, customPacks: { sizeRates: { sellBy: "KG", sizes: [{ mm: 12, kgPerBar: 10.66, rate: 64 }] } } } });
  const tmtL = await req("POST", "/vendor/listings", { token: va, body: { masterProductId: tmtM.body.id, stockQty: 5000, customPacks: { sizeRates: { sizes: [{ mm: 12, rate: 62.5, mrp: 64 }], slabs: [], delivery: { limitKg: 1000, below: 800, above: 0 } } } } });
  await approve(tmtL);
  const tmt = (quantity) => ({ id: tmtL.body.id, sizeMm: 12, quantity });
  const withTmt = await buy([tmt(700), gitti(20, 400)]);
  // 700 kg stays under the 1,000 kg limit: the 400 CFT of gitti never counts as TMT weight
  ok(withTmt.body.orders?.length === 1 && money(withTmt).fee === 800 && money(withTmt).total === 43750 + 22040 + 800, "TMT + gitti from one shop: gitti doesn't count as TMT weight", money(withTmt));
  const twoCharges = await buy([tmt(100), sand(100)]);
  ok(money(twoCharges).fee === 1600 && money(twoCharges).total === 6250 + 4500 + 1600, "TMT + sand from one shop: both delivery charges apply", money(twoCharges));
  ok((await stock(tmtL)) === 4200, "TMT stock still falls by kg");
  ok((await buy([tmt(100), gitti(20, 99)])).status === 400, "TMT in the order doesn't help reach the gitti minimum");

  // ---- Cancel and return
  const cancel = await req("PATCH", `/orders/${sandOnly.body.order.id}/status`, { token: admin, body: { status: "CANCELLED" } });
  ok(cancel.status === 200 && (await stock(sandL)) === 10000, "cancel changes no stock", cancel.body);
  const del = await req("PATCH", `/orders/${mixedSizes.body.order.id}/status`, { token: admin, body: { status: "DELIVERED" } });
  const ret = await req("POST", "/returns", { token: admin, body: { orderId: mixedSizes.body.order.id, items: [{ itemId: it.id, quantity: 10 }], returnReason: "Excess" } });
  ok(del.status === 200 && ret.status === 400 && /can't be returned/.test(ret.body.error) && (await prisma.orderReturn.count({ where: { orderId: mixedSizes.body.order.id } })) === 0, "the return desk refuses sand and gitti", ret.body);

  // ---- Admin edits after vendors are selling
  const patch = (customPacks) => req("PATCH", `/master-products/${gittiM.body.id}`, { token: admin, body: { name: "Dala Gitti", customPacks } });
  ok((await patch({ sizeRates: { sellBy: "KG", sizes: [{ mm: 20, kgPerBar: 1, rate: 60 }] } })).status === 400, "the selling unit is locked once vendors sell it");
  await patch({ sizeRates: { sellBy: "CFT", minQty: 150, sizes: gittiSizes.filter((s) => s.mm !== 20) } });
  const live = await prisma.vendorProduct.findUnique({ where: { id: gittiL.body.id } });
  ok(Number(live.price) === 60 && (await buy([gitti(20, 100)])).status === 400, "size removed by admin: off sale at once, headline price moves to the next size", live.price);
  const raised = await buy([gitti(10, 120)]);
  ok(raised.status === 400 && /starts at 150 CFT/.test(raised.body.error), "admin raises the lowest minimum: it applies at once, above the vendor's own", raised.body);

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
