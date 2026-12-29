// Checkout never sells more than the shop has: refused whole, also when two orders race (docs/rules.md 3.1, issue #93).
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const session = (sub, phone) => jwt.sign({ sub, role: "CUSTOMER", phone, tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const c1 = session(ids.c1, "8000000001");
  const c2 = session(ids.c2, "8000000002");
  const buy = async (token, items, extra = {}) => {
    const r = await fetch(`${BASE}/orders/checkout`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" }, ...extra }) });
    return { status: r.status, body: await r.json() };
  };
  const a = (quantity) => ({ id: ids.la, name: "Cement Bag", quantity });
  const b = (quantity) => ({ id: ids.lb, name: "Cement Bag", quantity });
  const setStock = (id, stockQty) => prisma.vendorProduct.update({ where: { id }, data: { stockQty } });
  const stock = async (id) => (await prisma.vendorProduct.findUnique({ where: { id } })).stockQty;
  const orders = () => prisma.order.count();
  const balance = async (id) => Number((await prisma.user.findUnique({ where: { id } })).walletBalance);
  const redemptions = (userId) => prisma.walletTransaction.count({ where: { userId, type: "ORDER_REDEMPTION" } });
  // The wallet balance is the sum of its transactions
  await prisma.walletTransaction.createMany({ data: [ids.c1, ids.c2].map((userId) => ({ userId, amount: 1000, type: "ADMIN_ADJUST", description: "Test" })) });
  await prisma.user.updateMany({ where: { id: { in: [ids.c1, ids.c2] } }, data: { walletBalance: 1000 } });
  const wallet = { useWallet: true, walletDiscount: 20 };
  const balanceFromLedger = async (id) => {
    const sum = await prisma.walletTransaction.aggregate({ where: { userId: id }, _sum: { amount: true } });
    await prisma.user.update({ where: { id }, data: { walletBalance: Number(sum._sum.amount) } });
  };

  // ---- One shop
  await setStock(ids.la, 5);
  const before = await orders();
  const six = await buy(c1, [a(6)], wallet);
  ok(six.status === 400 && /Only 5 .*Cement Bag left in stock/.test(six.body.error), "6 of 5 refused: the message names the product and what is left", six);
  const split = await buy(c1, [a(3), a(3)]);
  ok(split.status === 400, "the same product on two lines counts together", split);
  ok((await orders()) === before && (await stock(ids.la)) === 5 && (await balance(ids.c1)) === 1000, "a refused order leaves no order, stock or wallet change");
  const five = await buy(c1, [a(5)], wallet);
  ok(five.status === 201 && (await stock(ids.la)) === 0 && (await balance(ids.c1)) === 980, "exactly what is left can be ordered", five.body);
  const none = await buy(c1, [a(1)]);
  ok(none.status === 400 && /Cement Bag.*none left in stock/.test(none.body.error) && (await stock(ids.la)) === 0, "nothing left: refused", none);

  // ---- Two shops in one cart
  await setStock(ids.la, 5);
  await setStock(ids.lb, 2);
  const beforeMixed = await orders();
  const mixed = await buy(c1, [a(1), b(3)]);
  ok(mixed.status === 400 && (await orders()) === beforeMixed && (await stock(ids.la)) === 5 && (await stock(ids.lb)) === 2, "one shop short: no order for either shop, no stock moves", mixed);

  // ---- Two shops: money (issue #144)
  await setStock(ids.la, 50);
  await setStock(ids.lb, 50);
  const priceA = Number((await prisma.vendorProduct.findUnique({ where: { id: ids.la } })).price);
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { price: 10 } });
  const walletBefore = await balance(ids.c1);
  const two = await buy(c1, [a(1), b(5)], { useWallet: true, walletDiscount: 40 });
  const used = (two.body.orders || []).reduce((sum, o) => sum + Number(o.walletDiscount), 0);
  ok(two.status === 201 && used === 40 && walletBefore - (await balance(ids.c1)) === 40, "wallet money the first shop's goods can't take goes to the second shop", two.body);
  const due = (two.body.orders || []).reduce((sum, o) => sum + Number(o.totalAmount), 0);
  const beforeShown = await orders();
  const stale = await buy(c1, [a(1), b(5)], { shownTotal: due });
  ok(stale.status === 409 && /have changed/.test(stale.body.error) && (await orders()) === beforeShown, "an order is refused when its total is not the one shown", stale);
  const right = await buy(c1, [a(1), b(5)], { shownTotal: due + 40 });
  ok(right.status === 201, "and accepted when it is", right.body);
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { price: priceA } });

  // ---- Paise prices: the server adds up exactly as the cart does (whole paise first, then whole rupees)
  await setStock(ids.la, 1000);
  await setStock(ids.lb, 1000);
  const priceB = Number((await prisma.vendorProduct.findUnique({ where: { id: ids.lb } })).price);
  const wrongTotals = [];
  for (const [price, qty, other, otherQty] of [[22.65, 90], [32.3, 85], [200.2, 6, 798.8, 1], [200.3, 1, 599.9, 3], [1.13, 50]]) {
    await prisma.vendorProduct.update({ where: { id: ids.la }, data: { price } });
    if (other) await prisma.vendorProduct.update({ where: { id: ids.lb }, data: { price: other } });
    const paise = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
    const goods = [price * qty, ...(other ? [other * otherQty] : [])].map(paise);
    const fee = paise(goods.reduce((x, y) => x + y, 0)) >= 2000 ? 0 : 49;
    const shownTotal = goods.reduce((sum, g) => sum + Math.round(g + fee), 0);
    const r = await buy(c1, [a(qty), ...(other ? [b(otherQty)] : [])], { shownTotal });
    if (r.status !== 201) wrongTotals.push({ price, qty, other, shownTotal, r });
  }
  ok(wrongTotals.length === 0, "carts with paise prices are charged what the cart shows", wrongTotals);
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { price: priceA } });
  await prisma.vendorProduct.update({ where: { id: ids.lb }, data: { price: priceB } });

  // ---- One customer, two orders at the same moment: the same wallet money can't pay for both
  const overspent = [];
  for (let i = 0; i < 80; i++) {
    await prisma.walletTransaction.deleteMany({ where: { userId: ids.c1 } });
    await prisma.walletTransaction.create({ data: { userId: ids.c1, amount: 100, type: "ADMIN_ADJUST", description: "Test" } });
    await prisma.user.update({ where: { id: ids.c1 }, data: { walletBalance: 100 } });
    await setStock(ids.la, 1000);
    await setStock(ids.lb, 1000);
    const spend = { useWallet: true, walletDiscount: 100 };
    const later = new Promise((r) => setTimeout(r, i % 30)).then(() => buy(c1, [b(30)], spend));
    const answers = await Promise.all([buy(c1, [a(30)], spend), later]);
    const left = Number((await prisma.walletTransaction.aggregate({ where: { userId: ids.c1 }, _sum: { amount: true } }))._sum.amount);
    if (left < 0 || answers.some((r) => ![201, 409].includes(r.status))) overspent.push({ i, left, s: answers.map((r) => r.status) });
  }
  ok(overspent.length === 0, "two orders at the same moment never spend the same wallet money", overspent);
  await prisma.walletTransaction.create({ data: { userId: ids.c1, amount: 1000, type: "ADMIN_ADJUST", description: "Test" } });
  await balanceFromLedger(ids.c1);

  // ---- Two customers at the same time. The race is only sometimes hit, so it is run several times.
  const race = async (name, itemsOne, itemsTwo, reset) => {
    const wrong = [];
    for (let i = 0; i < 15; i++) {
      await reset();
      const start = { orders: await orders(), b1: await balance(ids.c1), b2: await balance(ids.c2), r1: await redemptions(ids.c1), r2: await redemptions(ids.c2) };
      const [one, two] = await Promise.all([buy(c1, itemsOne, wallet), buy(c2, itemsTwo, wallet)]);
      const paid = [start.b1 - (await balance(ids.c1)), start.b2 - (await balance(ids.c2))];
      const logged = [(await redemptions(ids.c1)) - start.r1, (await redemptions(ids.c2)) - start.r2];
      const won = [one, two].map((r) => r.status === 201);
      const loser = won[0] ? two : one;
      const good = won[0] !== won[1] && loser.status === 400 && /left in stock/.test(loser.body.error) &&
        won.every((w, n) => paid[n] === (w ? 20 : 0) && logged[n] === (w ? 1 : 0)) &&
        (await orders()) === start.orders + new Set(itemsOne.map((it) => it.id)).size && (await stock(ids.la)) === 0;
      if (!good) wrong.push({ s: [one.status, two.status], e: loser.body.error, paid, logged, left: await stock(ids.la) });
    }
    ok(wrong.length === 0, name, wrong);
  };
  await race("two orders for the last units: one wins, the other gets a stock message and keeps its wallet money", [a(5)], [a(5)], () => setStock(ids.la, 5));
  await race("the same two products in opposite order: still one winner, never a server error", [a(5), b(5)], [b(5), a(5)], async () => { await setStock(ids.la, 5); await setStock(ids.lb, 5); });

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
