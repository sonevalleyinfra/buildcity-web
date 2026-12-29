// Orders after checkout: status changes at the same moment, wallet money back on cancel, returns of the right line,
// addresses of placed orders, a customer's own cancel, several phones per shop, and a checkout sent twice.
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const session = (sub, phone, role = "CUSTOMER") => jwt.sign({ sub, role, phone, tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const c1 = session(ids.c1, "8000000001");
  const c2 = session(ids.c2, "8000000002");
  const vA = session(ids.ua, "9000000001", "VENDOR");
  const vB = session(ids.ub, "9000000002", "VENDOR");
  const admin = session(ids.admin, "9999999999", "ADMIN");
  const req = async (method, p, token, body) => {
    const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const buy = (token, items, extra = {}) => req("POST", "/orders/checkout", token, { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" }, ...extra });
  const a = (quantity) => ({ id: ids.la, name: "Cement Bag", quantity });
  const b = (quantity) => ({ id: ids.lb, name: "Cement Bag", quantity });
  const setStatus = (id, status, token = admin) => req("PATCH", `/orders/${id}/status`, token, { status });
  const cancelOwn = (id, token = c1) => req("POST", `/orders/${id}/cancel`, token);
  const statusOf = async (id) => (await prisma.order.findUnique({ where: { id } })).status;
  const stock = async (id) => (await prisma.vendorProduct.findUnique({ where: { id } })).stockQty;
  const balance = async (id) => Number((await prisma.user.findUnique({ where: { id } })).walletBalance);
  const ledger = (orderId, type) => prisma.walletTransaction.findMany({ where: { orderId, ...(type ? { type } : {}) } });
  const notices = async (userId, text) => prisma.notification.findMany({ where: { userId, message: { contains: await text } }, orderBy: { createdAt: "asc" } });
  const short = async (id) => require("../src/orderNumber").orderLabel(await prisma.order.findUnique({ where: { id } }));
  const wallet = { useWallet: true, walletDiscount: 20 };

  await prisma.walletTransaction.deleteMany({});
  await prisma.walletTransaction.create({ data: { userId: ids.c1, amount: 1000, type: "ADMIN_ADJUST", description: "Test" } });
  await prisma.user.update({ where: { id: ids.c1 }, data: { walletBalance: 1000 } });
  await prisma.vendorProduct.updateMany({ where: { id: { in: [ids.la, ids.lb] } }, data: { stockQty: 1000 } });
  await req("GET", "/settings/wallet");
  await prisma.appSetting.upsert({ where: { id: "wallet_config" }, update: {}, create: { id: "wallet_config" } });
  await prisma.appSetting.update({ where: { id: "wallet_config" }, data: { cashbackEnabled: true, cashbackType: "PERCENTAGE", cashbackValue: 2, minOrderForCashback: 100, maxCashbackCap: 500, walletRedeemEnabled: true, referralEnabled: true, referralRewardType: "PERCENTAGE", referrerReward: 1 } });
  await prisma.user.update({ where: { id: ids.c1 }, data: { referredBy: ids.c2 } });

  // ---- 1. Two people at the same moment
  const several = async (name, run) => {
    const wrong = [];
    for (let i = 0; i < 10; i++) { const bad = await run(); if (bad) wrong.push(bad); }
    ok(wrong.length === 0, name, wrong);
  };
  await several("the shop, the admin and the customer cancel together: stock and wallet money come back once", async () => {
    const start = { stock: await stock(ids.la), wallet: await balance(ids.c1) };
    const { id } = (await buy(c1, [a(3)], wallet)).body.order;
    const answers = await Promise.all([setStatus(id, "CANCELLED", vA), setStatus(id, "CANCELLED"), cancelOwn(id), setStatus(id, "CANCELLED")]);
    const end = { stock: await stock(ids.la), wallet: await balance(ids.c1), refunds: (await ledger(id, "ORDER_REFUND")).length, told: (await notices(ids.c1, short(id))).length };
    return end.stock === start.stock && end.wallet === start.wallet && end.refunds === 1 && end.told === 1 && answers.every((r) => r.status === 200) ? null : { start, end, s: answers.map((r) => r.status) };
  });
  await several("two people mark it delivered together: cashback and commission are paid once", async () => {
    const start = [await balance(ids.c1), await balance(ids.c2)];
    const { id } = (await buy(c1, [a(3)])).body.order;
    await Promise.all([setStatus(id, "DELIVERED", vA), setStatus(id, "DELIVERED"), setStatus(id, "DELIVERED")]);
    const end = [await balance(ids.c1), await balance(ids.c2)];
    const rows = [(await ledger(id, "ORDER_CASHBACK")).length, (await ledger(id, "REFERRAL_BONUS")).length];
    const told = await notices(ids.c1, short(id));
    const saysSo = told.length === 1 && told[0].title === "📦 Order delivered" && /has been delivered\. ₹24 cashback is in your BuildCity wallet\.$/.test(told[0].message);
    return end[0] - start[0] === 24 && end[1] - start[1] === 12 && rows.join() === "1,1" && saysSo ? null : { start, end, rows, told };
  });
  await several("cancel and delivered together: one wins, and money and stock match it", async () => {
    const start = await stock(ids.la);
    const { id } = (await buy(c1, [a(3)])).body.order;
    const answers = await Promise.all([setStatus(id, "CANCELLED", vA), setStatus(id, "DELIVERED")]);
    const status = await statusOf(id);
    const paid = (await ledger(id, "ORDER_CASHBACK")).length;
    const back = (await stock(ids.la)) === start;
    const good = answers.map((r) => r.status).sort().join() === "200,400" && (status === "CANCELLED" ? back && paid === 0 : status === "DELIVERED" && !back && paid === 1);
    return good ? null : { status, paid, back, s: answers.map((r) => r.status) };
  });

  // A step that fails undoes the whole change, so it can simply be done again
  const failing = (await buy(c1, [a(3)])).body.order.id;
  await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION test_refuse_cashback() RETURNS trigger AS $$ BEGIN IF NEW.type = 'ORDER_CASHBACK' THEN RAISE EXCEPTION 'test'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
  await prisma.$executeRawUnsafe("CREATE TRIGGER test_refuse_cashback BEFORE INSERT ON wallet_transactions FOR EACH ROW EXECUTE FUNCTION test_refuse_cashback()");
  const broken = await setStatus(failing, "DELIVERED");
  const afterBroken = { status: await statusOf(failing), rows: (await ledger(failing)).length };
  await prisma.$executeRawUnsafe("DROP TRIGGER test_refuse_cashback ON wallet_transactions");
  await prisma.$executeRawUnsafe("DROP FUNCTION test_refuse_cashback()");
  const retried = await setStatus(failing, "DELIVERED");
  ok(broken.status === 500 && afterBroken.status === "PENDING" && afterBroken.rows === 0 && retried.status === 200 && (await ledger(failing, "ORDER_CASHBACK")).length === 1, "cashback fails: the order is not marked delivered, and the second try pays it", { broken, afterBroken, retried: retried.status });
  await prisma.user.update({ where: { id: ids.c1 }, data: { referredBy: "deleted-account" } });
  const orphan = (await buy(c1, [a(3)])).body.order.id;
  ok((await setStatus(orphan, "DELIVERED")).status === 200 && (await ledger(orphan, "ORDER_CASHBACK")).length === 1, "a deleted referrer does not stop the delivery or the cashback");
  await prisma.user.update({ where: { id: ids.c1 }, data: { referredBy: null } });

  // ---- 2. Wallet money used on a cancelled order
  const beforeWallet = await balance(ids.c1);
  const paid = (await buy(c1, [a(1)], wallet)).body.order;
  const used = await ledger(paid.id, "ORDER_REDEMPTION");
  ok(used.length === 1 && Number(used[0].amount) === -20 && (await balance(ids.c1)) === beforeWallet - 20, "the wallet entry of a checkout names its order", used);
  const cancelled = await setStatus(paid.id, "CANCELLED", vA);
  const refund = await ledger(paid.id, "ORDER_REFUND");
  const sum = Number((await prisma.walletTransaction.aggregate({ where: { userId: ids.c1 }, _sum: { amount: true } }))._sum.amount);
  ok(cancelled.status === 200 && refund.length === 1 && Number(refund[0].amount) === 20 && (await balance(ids.c1)) === beforeWallet && sum === beforeWallet, "the shop cancels: the 20 rupees are back, in the balance and in the passbook", { refund, sum, beforeWallet });
  const told = await notices(ids.c1, short(paid.id));
  ok(told.length === 1 && /cancelled/.test(told[0].message) && /₹20 is back in your BuildCity wallet/.test(told[0].message), "the customer is told, with the order number the app shows", told);
  const seen = (await req("GET", `/orders/${paid.id}`, c1)).body;
  ok(seen?.walletReturned === 20, "the order says how much came back", seen?.walletReturned);
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { price: 10 } });
  const split = (await buy(c1, [a(1), b(5)], { useWallet: true, walletDiscount: 40 })).body.orders;
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { price: 400 } });
  const splitUsed = await prisma.walletTransaction.findFirst({ where: { userId: ids.c1, type: "ORDER_REDEMPTION" }, orderBy: { createdAt: "desc" } });
  ok(split.length === 2 && split.every((o) => Number(o.walletDiscount) > 0) && splitUsed.orderId === null && Number(splitUsed.amount) === -40, "wallet money split over two orders stays one entry without an order", splitUsed);
  const beforeSplit = await balance(ids.c1);
  for (const o of split) await setStatus(o.id, "CANCELLED");
  ok((await balance(ids.c1)) === beforeSplit + 40, "cancelling both gives each part back");

  // ---- 3. Return desk: two sizes of one listing
  const line = (sizeMm, priceAtPurchase, quantity) => ({ vendorId: ids.va, vendorProductId: ids.la, productName: "TMT Bar", sizeMm, sellUnit: "KG", priceAtPurchase, quantity, totalPrice: priceAtPurchase * quantity });
  const tmt = await prisma.order.create({ data: { customerId: ids.c1, totalAmount: 37000, deliveryFee: 0, status: "DELIVERED", items: { create: [line(8, 70, 100), line(12, 60, 500)] } }, include: { items: true } });
  const twelve = tmt.items.find((it) => it.sizeMm === 12);
  const back = (item) => req("POST", "/returns", admin, { orderId: tmt.id, items: [{ vendorProductId: ids.la, productName: "TMT Bar", ...item }] });
  const stockBefore = await stock(ids.la);
  const returned = await back({ itemId: twelve.id, returnQty: 200 });
  ok(returned.status === 201 && returned.body.returnRecord.returnItems[0].itemId === twelve.id && returned.body.returnRecord.returnItems[0].sizeMm === 12 && returned.body.summary.grossReturnItemsValue === 12000, "200 kg of 12 mm is returned as 12 mm, at its own rate", returned.body);
  ok((await stock(ids.la)) === stockBefore + 200, "and goes back to stock once");
  const stranger = await back({ itemId: "not-in-this-order", returnQty: 1 });
  ok(stranger.status === 400 && /not found in this order/.test(stranger.body.error), "a line that is not in the order is refused, not swapped for another size", stranger);
  ok((await back({ returnQty: 10 })).status === 201, "without a line id the listing still finds a line");

  const paise = await prisma.order.create({ data: { customerId: ids.c1, totalAmount: 932, deliveryFee: 0, status: "DELIVERED", items: { create: [line(8, 310.55, 3)] } }, include: { items: true } });
  const paiseBack = await req("POST", "/returns", admin, { orderId: paise.id, items: [{ itemId: paise.items[0].id, returnQty: 3 }] });
  ok(paiseBack.status === 201 && paiseBack.body.returnRecord.returnItems[0].total === 931.65, "a line total is kept in paise, without a long tail", paiseBack.body);

  // ---- 11. The return is told and shown
  const custNotice = (await notices(ids.c1, short(tmt.id)))[0];
  const shopNotice = (await notices(ids.ua, short(tmt.id)))[0];
  ok(/200 kg TMT Bar returned/.test(custNotice?.message) && /Cash refund: ₹12,000/.test(custNotice?.message), "the customer is told what was returned and the cash", custNotice);
  ok(/200 kg TMT Bar returned and added back to your stock/.test(shopNotice?.message), "the shop is told too", shopNotice);
  const mine = (await req("GET", "/orders/me", c1)).body.find((o) => o.id === tmt.id);
  const shop = (await req("GET", `/orders/vendor/${ids.va}`, vA)).body.find((o) => o.id === tmt.id);
  ok(mine?.returns?.length === 2 && Number(mine.returns[0].netRefundCash) === 12000 && !("drPhone" in mine.returns[0]), "the customer's order carries the return", mine?.returns);
  ok(shop?.returns?.length === 2 && shop.returns[0].returnItems[0].quantity === 200, "and so does the shop's", shop?.returns);

  // ---- 4. Addresses of placed orders
  const site = { fullName: "Site One", phone: "8000000001", street: "1 Old Road", city: "Varanasi", pincode: "221001" };
  const saved = (await req("POST", "/addresses", c1, site)).body;
  const sent = (await buy(c1, [a(1)], { address: site })).body.order.id;
  const spare = (await req("POST", "/addresses", c1, { ...site, street: "9 Unused Lane" })).body;
  const delivery = async (id) => { const { address: d } = await prisma.order.findUnique({ where: { id }, include: { address: true } }); return d && [d.fullName, d.phone, d.street, d.pincode].join("|"); };
  const original = "Site One|8000000001|1 Old Road|221001";
  const list = async () => (await req("GET", "/addresses/me", c1)).body.map((x) => x.street).filter((x) => !x.startsWith("12 Test Road")).sort().join(); // where buy() sends its orders
  ok((await delivery(sent)) === original, "the order is sent to the saved address", await delivery(sent));
  const edited = await req("PUT", `/addresses/${saved.id}`, c1, { street: "2 New Road", phone: "8111111111" });
  ok(edited.status === 200 && edited.body.id === saved.id && edited.body.street === "2 New Road" && (await delivery(sent)) === original, "editing the address leaves the order as it was", await delivery(sent));
  ok((await list()) === "2 New Road,9 Unused Lane", "the customer sees only the new version", await list());
  await req("POST", "/addresses", c1, { ...site, street: "2 New Road", phone: "8222222222" });
  const second = (await buy(c1, [a(1)], { address: { ...site, street: "2 New Road" } })).body.order.id;
  await req("POST", "/addresses", c1, { ...site, street: "2 New Road", phone: "8333333333", fullName: "Someone Else" });
  ok((await delivery(second)) === "Site One|8222222222|2 New Road|221001", "saving the same street again with another phone does not change the order", await delivery(second));
  const copy = (extra) => prisma.address.create({ data: { userId: ids.c1, regionId: ids.reg, fullName: "C", phone: "8000000001", street: "Same Lane 5", city: "Varanasi", state: "UP", pincode: "221001", ...extra } });
  const [one] = [await copy(), await copy({ street: "same lane 5 " }), await copy({ pincode: "221002" })];
  await req("DELETE", `/addresses/${one.id}`, c1);
  const sameLane = await prisma.address.findMany({ where: { userId: ids.c1, archivedAt: null, street: { contains: "same lane 5", mode: "insensitive" } } });
  ok(sameLane.length === 1 && sameLane[0].pincode === "221002", "deleting an address also removes its copies, and nothing else", sameLane);
  await prisma.address.deleteMany({ where: { id: sameLane[0]?.id } });
  const gone = await req("DELETE", `/addresses/${saved.id}`, c1);
  ok(gone.status === 200 && (await delivery(second)) === "Site One|8222222222|2 New Road|221001" && (await delivery(sent)) === original && (await list()) === "9 Unused Lane", "deleting it leaves both orders as they were", await list());
  const third = (await buy(c1, [a(1)], { address: { ...site, street: "2 New Road", phone: "8444444444" } })).body.order.id;
  await req("DELETE", `/addresses/${(await prisma.order.findUnique({ where: { id: third } })).addressId}`, c1);
  ok((await delivery(third)) === "Site One|8444444444|2 New Road|221001", "an address deleted while its order is new stays on that order", await delivery(third));
  ok((await req("PUT", `/addresses/${saved.id}`, c2, { street: "Hacked" })).status !== 200, "someone else's address can't be edited");
  await req("DELETE", `/addresses/${spare.id}`, c1);
  ok((await prisma.address.count({ where: { id: spare.id } })) === 0, "an address no order uses is really removed");

  // Details a driver can't use are refused; what is already saved keeps working
  const addressCount = () => prisma.address.count({ where: { userId: ids.c2 } });
  const good = { fullName: "Two", phone: "+91 10000 00002", street: "Plot 5", city: "Varanasi", pincode: "221002" };
  const before2 = await addressCount();
  for (const [bad, says] of [[{ phone: "123" }, /10-digit/], [{ phone: "12345678901" }, /10-digit/], [{ street: "x" }, /full address/], [{ street: "    x    " }, /full address/], [{ pincode: "99" }, /6-digit/], [{ pincode: "22100a" }, /6-digit/]]) {
    const r = await req("POST", "/addresses", c2, { ...good, ...bad });
    ok(r.status === 400 && says.test(r.body.error) && (await addressCount()) === before2, `saving ${JSON.stringify(bad)} is refused`, r);
  }
  const fine = await req("POST", "/addresses", c2, good);
  ok(fine.status === 201, "a 10-digit number with +91 is accepted", fine);
  for (const bad of [{ phone: "123" }, { street: "x" }, { pincode: "99" }]) {
    ok((await req("PUT", `/addresses/${fine.body.id}`, c2, bad)).status === 400, `changing it to ${JSON.stringify(bad)} is refused`);
  }
  const badCheckout = await buy(c2, [b(1)], { address: { street: "77 Other Road", phone: "123", pincode: "221001" } });
  ok(badCheckout.status === 400 && /10-digit/.test(badCheckout.body.error) && (await addressCount()) === before2 + 1, "a new address with a bad phone is refused at checkout too", badCheckout);
  const old = await prisma.address.create({ data: { userId: ids.c2, regionId: ids.reg, fullName: "Old", phone: "123", street: "x", city: "Varanasi", pincode: "99" } });
  const oldEdit = await req("PUT", `/addresses/${old.id}`, c2, { fullName: "Old Name", phone: "123", street: "x", pincode: "99", isDefault: true });
  const oldOrder = await buy(c2, [b(1)], { address: { fullName: "Old Name", street: "x", phone: "123", pincode: "99" } });
  ok(oldEdit.status === 200 && oldOrder.status === 201 && (await req("POST", "/addresses", c2, { fullName: "Old", phone: "123", street: "x", city: "Varanasi", pincode: "99" })).status === 200, "an address saved before this check can still be used", { oldEdit, oldOrder: oldOrder.status });

  // ---- 6. A customer cancels their own order
  const stockNow = await stock(ids.la);
  const walletNow = await balance(ids.c1);
  const own = (await buy(c1, [a(2)], wallet)).body.order.id;
  ok((await cancelOwn(own, c2)).status === 404 && (await cancelOwn(own, null)).status === 401 && (await statusOf(own)) === "PENDING", "only the customer who placed it can cancel it");
  ok((await req("GET", `/orders/${own}`, c2)).status === 404 && (await req("GET", `/orders/${own}`, vB)).status === 404 && (await req("GET", `/orders/${own}`, c1)).body.id === own, "and only they can open it");
  const byMe = await cancelOwn(own);
  ok(byMe.status === 200 && byMe.body.status === "CANCELLED" && byMe.body.walletReturned === 20 && (await stock(ids.la)) === stockNow && (await balance(ids.c1)) === walletNow, "pending: cancelled, stock and wallet money are back", byMe.body);
  ok((await notices(ids.ua, short(own))).length === 1 && /cancelled by the customer/.test((await notices(ids.ua, short(own)))[0].message), "the shop is told");
  ok((await cancelOwn(own)).status === 200 && (await balance(ids.c1)) === walletNow && (await notices(ids.ua, short(own))).length === 1, "cancelling again changes nothing");
  for (const [status, allowed] of [["CONFIRMED", true], ["PROCESSING", true], ["SHIPPED", false], ["OUT_FOR_DELIVERY", false], ["DELIVERED", false], ["COMPLETED", false]]) {
    const { id } = (await buy(c1, [a(1)])).body.order;
    await setStatus(id, status);
    const r = await cancelOwn(id);
    ok(allowed ? r.status === 200 && (await statusOf(id)) === "CANCELLED" : r.status === 400 && (await statusOf(id)) === status, `${status}: ${allowed ? "can" : "can't"} be cancelled by the customer`, r);
  }

  // ---- 4b. Order numbers
  const { ORDER_NUMBER, mixDigits, makeOrderNumber, ensureOrderNumbers } = require("../src/orderNumber");
  ok(new Set(Array.from({ length: 10000 }, (_, i) => mixDigits(i + 9995))).size === 10000, "10,000 orders in a row get 10,000 different numbers");
  ok(makeOrderNumber(1, "2026-12-28T18:29:00Z").startsWith("261228-") && makeOrderNumber(1, "2026-12-28T18:31:00Z").startsWith("261229-"), "the date turns at midnight in India");
  const numbered = await Promise.all(Array.from({ length: 6 }, () => buy(c1, [a(1), b(1)])));
  const given = numbered.flatMap((r) => r.body.orders.map((o) => o.orderNumber));
  ok(given.length === 12 && new Set(given).size === 12 && given.every((n) => ORDER_NUMBER.test(n)), "orders placed together each get their own number, one per shop", given);
  const oldId = numbered[0].body.orders[0].id;
  await prisma.order.update({ where: { id: oldId }, data: { orderNumber: "cmoldnumber0001", createdAt: new Date("2026-11-05T20:00:00Z") } });
  await Promise.all([ensureOrderNumbers(prisma, { log: { log() {}, error() {} } }), ensureOrderNumbers(prisma, { log: { log() {}, error() {} } })]);
  const renewed = (await prisma.order.findUnique({ where: { id: oldId } })).orderNumber;
  ok(/^261106-\d{4}$/.test(renewed), "an older order gets a number from its own date", renewed);
  ok((await prisma.order.findUnique({ where: { id: numbered[1].body.orders[0].id } })).orderNumber === given[2], "a number never changes once given");
  for (const q of [renewed, `#${renewed}`, renewed.replace(/-/g, " ").toLowerCase(), renewed.replace(/\D/g, ""), renewed.slice(-4), oldId.slice(-4)]) {
    const hit = await req("GET", `/returns/search?q=${encodeURIComponent(q)}`, admin);
    ok(hit.body.some?.((o) => o.id === oldId), `the return desk finds it by "${q === oldId.slice(-4) ? "its old code" : q.replace(/\d{4}$/, "NNNN")}"`, hit.body?.error);
  }

  // ---- 5. Several phones per shop
  const ring = async () => {
    const { id } = (await buy(c1, [a(1)])).body.order;
    for (let i = 0; i < 30; i++) {
      const pushes = ((await req("GET", "/_staging/outbox", admin)).body?.entries || []).filter((e) => e.kind === "push" && e.payload.message.data.orderId === id);
      if (pushes.length > 0) return { id, tokens: pushes.map((e) => e.payload.message.token).sort().join(), body: pushes[0].payload.message.notification.body };
      await new Promise((r) => setTimeout(r, 50));
    }
    return { id, tokens: "" };
  };
  const register = (token, who = vA) => req("POST", "/vendor/fcm-token", who, { token });
  const logout = (token) => req("POST", "/vendor/fcm-token/deregister", vA, { vendorId: ids.va, ...(token === undefined ? {} : { token }) });
  await register("phone-1");
  await register("phone-2");
  await register("phone-1");
  let rang = await ring();
  ok(rang.tokens === "phone-1,phone-2", "a new order rings on both phones, once each", rang);
  ok(rang.body?.includes(await short(rang.id)), "with the order number the app shows", rang.body);
  await logout(null);
  await logout();
  ok((await ring()).tokens === "phone-1,phone-2", "logging out in a browser leaves both ringing");
  await logout("phone-1");
  ok((await ring()).tokens === "phone-2", "logging out on one phone stops only that phone");
  await register("phone-3");
  await register("phone-2", vB);
  ok((await ring()).tokens === "phone-3", "a phone that signs in to another shop stops ringing for the first");
  await Promise.all(["phone-4", "phone-5", "phone-6"].map((t) => register(t)));
  ok((await ring()).tokens === "phone-3,phone-4,phone-5,phone-6", "phones signing in at the same moment are all kept", (await ring()).tokens);
  await req("POST", "/vendor/fcm-token/deregister", admin, { vendorId: ids.va });
  ok((await prisma.$queryRawUnsafe("SELECT 1 FROM vendor_fcm_tokens WHERE vendor_id LIKE $1", `${ids.va}%`)).length === 0, "an admin can still unlink the whole shop");

  // ---- 12. The same checkout sent twice
  const sentTwice = [];
  for (let i = 0; i < 10; i++) {
    const key = `twice-${i}`;
    const start = { orders: await prisma.order.count(), wallet: await balance(ids.c1) };
    // Exactly enough stock for one order, so the slower request may also fail on the stock
    await prisma.vendorProduct.update({ where: { id: ids.la }, data: { stockQty: 2 } });
    const answers = await Promise.all([1, 2, 3].map(() => buy(c1, [a(2), b(1)], { ...wallet, idempotencyKey: key })));
    const sets = new Set(answers.map((r) => (r.body.orders || []).map((o) => o.id).join()));
    const good = answers.every((r) => r.status < 300 && r.body.success) && sets.size === 1 && answers.filter((r) => r.body.isDuplicate).length === 2 && (await prisma.order.count()) === start.orders + 2 && (await balance(ids.c1)) === start.wallet - 20;
    if (!good) sentTwice.push({ answers: answers.map((r) => [r.status, r.body.error, (r.body.orders || []).length]), spent: start.wallet - (await balance(ids.c1)) });
  }
  ok(sentTwice.length === 0, "the same checkout three times at once: one order, and every answer is that order", sentTwice);
  const other = await buy(c2, [b(1)], { idempotencyKey: "twice-0" });
  ok(other.status === 409 && !other.body.order, "another customer never gets it", other.body);

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
