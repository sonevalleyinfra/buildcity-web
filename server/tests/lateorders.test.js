// An order that nobody accepts rings again (src/lateOrders.js): the shop after 10 minutes, rep and admin after 30, by day,
// each once. Days in the future, so the running server, which looks once a minute too, leaves these orders alone.
const path = require("path");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { remindOfLateOrders } = require("../src/lateOrders");
const outbox = require("../src/outbox");
const push = require("../src/pushService");
const { staffDevice } = require("../src/staffNotices");
const prisma = new PrismaClient();
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };

// India time on a day of January 2031
const at = (day, time) => new Date(`2031-01-${String(day).padStart(2, "0")}T${time}:00+05:30`);

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  await prisma.$executeRawUnsafe("DROP TABLE order_reminders"); // as on a server that never had it
  const elsewhere = await prisma.region.create({ data: { name: "Mirzapur" } });
  const rep = async (phone, regionId) => {
    const user = await prisma.user.create({ data: { phone, name: `Rep ${phone}`, role: "DR" } });
    await prisma.dR.create({ data: { userId: user.id, name: user.name, phone, password: "x", regionId } });
    return user.id;
  };
  push.setPrismaClient(prisma);
  await push.saveToken(ids.va, "shop-a");
  await push.saveToken(ids.vb, "shop-b");
  await push.saveToken(staffDevice(ids.admin), "admin");
  await push.saveToken(staffDevice(await rep("7000000001", ids.reg)), "rep");
  await push.saveToken(staffDevice(await rep("7000000002", elsewhere.id)), "other-rep");

  let digits = 1000;
  const order = (vendorId, createdAt, totalAmount = 5400) => prisma.order.create({
    data: {
      customerId: ids.c1, totalAmount, createdAt, orderNumber: `310110-${digits++}`,
      items: { create: [{ vendorId, productName: "Cement Bag", priceAtPurchase: totalAmount, quantity: 1, totalPrice: totalAmount }] },
    },
  });
  const accept = ({ id }) => prisma.order.update({ where: { id }, data: { status: "CONFIRMED" } });
  // What rings at this minute: [{ to, title, body, data }]
  const rings = async (now, ...servers) => {
    outbox._resetForTests();
    await Promise.all([prisma, ...servers].map((db) => remindOfLateOrders(db, now)));
    return outbox.list().map(({ payload: { message: m } }) => ({ to: m.token, title: m.notification.title, body: m.notification.body, data: m.data })).sort((a, b) => a.to.localeCompare(b.to));
  };
  const to = (list) => list.map((m) => m.to).join();

  // ---- One order by day
  const first = await order(ids.va, at(10, "11:00"));
  ok((await rings(at(10, "11:09"))).length === 0, "a new order: 9 minutes are no reason to ring again");
  let got = await rings(at(10, "11:10"));
  ok(to(got) === "shop-a" && got[0].title === "An order is still waiting" && got[0].body === "#310110-1000, ₹5,400. Open the app and accept it.", "after 10 minutes the shop's phone rings again, also where the table wasn't there yet", got);
  ok(got[0]?.data.type === "ORDER_WAITING" && got[0].data.tab === "orders" && got[0].data.orderId === first.id && got[0].data.orderNumber === "310110-1000", "a tap opens that order", got);
  ok((await rings(at(10, "11:11"))).length === 0 && (await rings(at(10, "11:29"))).length === 0, "but only once, and rep and admin aren't told yet");
  got = await rings(at(10, "11:30"));
  ok(to(got) === "admin,rep" && got.every((m) => m.title === "Shop A hasn't answered" && m.body === "#310110-1000, ₹5,400, is still waiting. Call the shop." && m.data.tab === "orders"), "after 30 minutes the district's rep and the admin are asked to call the shop", got);
  ok((await rings(at(10, "11:31"))).length === 0 && (await rings(at(10, "19:00"))).length === 0, "that too only once");
  await accept(first);

  // ---- Accepted in time
  const quick = await order(ids.va, at(11, "11:00"));
  await accept(quick);
  const slow = await order(ids.vb, at(11, "11:00"));
  got = await rings(at(11, "11:10"));
  ok(to(got) === "shop-b", "an accepted order rings nowhere", got);
  await accept(slow);
  ok((await rings(at(11, "11:40"))).length === 0, "nobody is asked to call a shop that has accepted since");

  // ---- Two copies of the server, as during a deployment
  await order(ids.va, at(12, "11:00"));
  const other = new PrismaClient();
  got = await rings(at(12, "11:10"), other, other);
  ok(to(got) === "shop-a", "two copies of the server ring once", got);
  got = await rings(at(12, "11:30"), other, other);
  ok(to(got) === "admin,rep", "for rep and admin too", got);
  await other.$disconnect();

  // ---- The night
  await order(ids.va, at(13, "19:55"), 700);
  await order(ids.va, at(13, "23:30"), 900);
  const early = await order(ids.vb, at(14, "04:00"), 12500);
  ok((await rings(at(13, "20:05"))).length === 0 && (await rings(at(14, "07:59"))).length === 0, "nobody is woken at night");
  got = await rings(at(14, "08:00"));
  ok(to(got) === "shop-a,shop-b" && got[0].title === "2 orders are still waiting" && got[0].body === "Open the app and accept them." && got[1].body.includes("₹12,500"), "in the morning each shop gets one message for all of them", got);
  ok(got[0].data.tab === "orders" && !("orderId" in got[0].data), "a tap on it opens the list", got);
  ok((await rings(at(14, "08:19"))).length === 0, "the shops have 20 minutes in the morning too");
  got = await rings(at(14, "08:20"));
  ok(got.length === 4 && got.filter((m) => m.to === "rep").map((m) => m.body).sort().join(" | ") === `#${early.orderNumber}, ₹12,500, is still waiting. Call the shop. | 2 orders are still waiting. Call the shop.`, "then rep and admin are told, once for each shop", got);

  // ---- Old ones
  await order(ids.va, at(20, "10:00"));
  ok((await rings(at(21, "10:01"))).length === 0, "an order of more than a day ago rings nobody");

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.order.deleteMany({ where: { createdAt: { gt: at(1, "00:00") } } });
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
