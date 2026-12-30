// Who hears what (staffNotices.js): the district's rep and the admin of new orders, shops and products to review; a shop
// of what became of them. A phone rings for the person signed in on it, and for nobody after signing out.
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { randomInt } = require("crypto");
const { hashOtp } = require("../src/otp");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 700) : ""); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const session = (sub, phone, role) => jwt.sign({ sub, role, phone, tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const req = async (method, p, token, body) => {
    const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const admin = session(ids.admin, "9999999999", "ADMIN");
  const vA = session(ids.ua, "9000000001", "VENDOR");
  const customer = session(ids.c1, "8000000001", "CUSTOMER");

  const elsewhere = await prisma.region.create({ data: { name: "Mirzapur" } });
  const rep = async (phone, regionId, off = {}) => {
    const user = await prisma.user.create({ data: { phone, name: `Rep ${phone}`, role: "DR" } });
    await prisma.dR.create({ data: { userId: user.id, name: user.name, phone, password: "x", regionId, ...off } });
    return { id: user.id, token: session(user.id, phone, "DR") };
  };
  const here = await rep("7000000001", ids.reg);
  const other = await rep("7000000002", elsewhere.id);
  const left = await rep("7000000003", ids.reg);

  // The messages sent since the last look: [{ to, type, tab, title, body }]
  let seen = new Set();
  const sent = async (ms = 700) => {
    await wait(ms);
    const { entries } = (await req("GET", "/_staging/outbox", admin)).body;
    const fresh = entries.filter((e) => e.kind === "push" && !seen.has(JSON.stringify(e)));
    seen = new Set(entries.map((e) => JSON.stringify(e)));
    return fresh.map(({ payload: { message: m } }) => ({ to: m.token, type: m.data.type, tab: m.data.tab, title: m.notification.title, body: m.notification.body }));
  };
  const to = (list) => list.map((m) => m.to).sort().join();
  await sent(0);

  // ---- A phone
  const register = (token, vendorId, device) => req("POST", "/vendor/fcm-token", token, { vendorId, token: device });
  const signOut = (token, vendorId, device) => req("POST", "/vendor/fcm-token/deregister", token, { vendorId, token: device });
  ok((await register(admin, ids.admin, "admin-phone")).status === 200 && (await register(here.token, here.id, "rep-phone")).status === 200, "the admin and a rep can register their own phone");
  await register(other.token, other.id, "other-rep-phone");
  await register(left.token, left.id, "left-rep-phone");
  await register(vA, ids.va, "shop-phone");
  ok((await register(here.token, ids.admin, "spy-phone")).status === 404 && (await register(vA, ids.admin, "shop-phone")).status === 200, "nobody can register a phone for somebody else");
  const rows = await prisma.$queryRawUnsafe("SELECT vendor_id, token FROM vendor_fcm_tokens WHERE token IN ('admin-phone', 'spy-phone', 'shop-phone') ORDER BY token");
  ok(rows.length === 3 && rows[0].vendor_id === `staff:${ids.admin}` && rows.slice(1).every((r) => r.token === "shop-phone" && [ids.va, ids.ua].includes(r.vendor_id)), "each phone belongs to the person signed in on it", rows);
  await prisma.dR.updateMany({ where: { userId: left.id }, data: { disabledAt: new Date(), status: "DISABLED" } });

  // ---- A new shop
  const phone = "9000000101";
  const device = "new-shop-phone";
  const password = `Ghat-${randomInt(1e8, 1e9)}`;
  await prisma.oTPVerification.create({ data: { phone, otp: hashOtp(phone, "123456"), expiresAt: new Date(Date.now() + 600000) } });
  const signUp = { shopName: "Ghat Traders", ownerName: "Suresh Gupta", phone, password, districtName: "Varanasi", fcmToken: device };
  ok((await req("POST", "/auth/vendor/register", null, { ...signUp, otp: "111111" })).status === 401 && (await sent()).length === 0, "a sign-up with a wrong OTP tells nobody");
  const made = await req("POST", "/auth/vendor/register", null, { ...signUp, otp: "123456" });
  let got = await sent();
  ok(made.status === 201 && to(got) === "admin-phone,rep-phone" && got.every((m) => m.tab === "vendors" && m.body.startsWith("Ghat Traders waits for your approval")), "a new shop: the district's rep and the admin are told, no other rep and nobody who has left", got);
  const shop = made.body.vendor.id;
  ok(made.body.vendor.addedByDr === "Self-Register", "a sign-up from an open district has nothing to add", made.body.vendor.addedByDr);
  for (const [number, address, note] of [["9000000102", "Civil Lines", "Self-Register: Civil Lines, Prayagraj (not open yet)"], ["9000000103", "", "Self-Register: Prayagraj (not open yet)"]]) {
    await prisma.oTPVerification.create({ data: { phone: number, otp: hashOtp(number, "123456"), expiresAt: new Date(Date.now() + 600000) } });
    const away = await req("POST", "/auth/vendor/register", null, { ...signUp, phone: number, address, districtName: "Prayagraj", fcmToken: null, otp: "123456" });
    ok(away.status === 201 && away.body.vendor.addedByDr === note, "one from a district that isn't open says so", away.body);
  }
  await sent();
  await req("PATCH", `/vendors/${shop}/status`, here.token, { status: "APPROVED" });
  got = await sent();
  ok(to(got) === device && got[0].title === "Your shop is approved", "once it is approved, the phone it signed up on is told", got);
  await req("PATCH", `/vendors/${shop}/status`, admin, { status: "SUSPENDED" });
  await req("PATCH", `/vendors/${shop}/status`, admin, { status: "APPROVED" });
  ok((await sent()).length === 0, "a shop that comes back from a suspension isn't told that it is new");

  // ---- Products to review
  const master = async (name) => (await prisma.productMaster.create({ data: { name, categoryId: (await prisma.category.findFirst()).id, suggestedPrice: 300, unit: "Bag" } })).id;
  const add = async (token, name) => (await req("POST", "/vendor/listings", token, { masterProductId: await master(name), vendorId: ids.va, regionName: "Varanasi", price: 300, mrp: 320, stockQty: 5 })).body.id;
  await prisma.vendorProduct.update({ where: { id: ids.laPending }, data: { approvalStatus: "APPROVED", isActive: true } });
  const first = await add(vA, "Birla White 5 kg");
  const second = await add(vA, "Fevicol 1 kg");
  got = await sent();
  ok(to(got) === "admin-phone,rep-phone" && got.every((m) => m.tab === "listings" && m.title === "Shop A: 2 products to review" && m.body.includes("approve them")), "two products added one after the other make one message", got);
  const byAdmin = await add(admin, "Teflon Tape");
  ok(byAdmin && (await sent()).length === 0, "a product the admin adds is live at once and rings nowhere");
  const decide = (id, approvalStatus, token = here.token) => req("PATCH", `/vendor/listings/${id}/status`, token, { approvalStatus });
  await decide(first, "APPROVED");
  await decide(first, "APPROVED");
  got = await sent();
  ok(to(got) === "shop-phone" && got[0].title === "Your product is live" && got[0].body === "Customers can order Birla White 5 kg now." && got[0].tab === "products", "the shop hears once that its product is live", got);
  await decide(second, "REJECTED");
  got = await sent();
  ok(to(got) === "shop-phone" && got[0].type === "PRODUCT_BACK" && got[0].body.includes("Fevicol 1 kg"), "and that one is not approved", got);
  await req("PATCH", `/vendor/listings/${second}`, vA, { price: 290 });
  got = await sent();
  ok(to(got) === "admin-phone,rep-phone" && got[0].title === "Shop A: 1 product to review" && got[0].body.includes("approve it"), "the corrected product waits for review again", got);
  await req("PATCH", `/vendor/listings/${second}`, vA, { price: 280 });
  await req("PATCH", `/vendor/listings/${first}`, vA, { price: 290 });
  ok((await sent()).length === 0, "changing a price tells nobody");
  await decide(first, "REJECTED", admin);
  await decide(second, "APPROVED", admin);
  await decide(first, "APPROVED", admin);
  got = await sent();
  ok(got.length === 1 && got[0].title === "2 of your products are live", "decisions made one after the other make one message, with what they came to", got);
  const third = await add(vA, "Araldite 90 g");
  await decide(third, "APPROVED");
  got = await sent();
  ok(to(got) === "shop-phone", "a product approved right away needs nobody any more", got);

  // ---- A new order
  const buy = (items) => req("POST", "/orders/checkout", customer, { items, regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" } });
  const { order } = (await buy([{ id: ids.la, quantity: 2 }])).body;
  got = (await sent()).filter((m) => m.type === "STAFF_NEW_ORDER");
  const total = `₹${Number(order.totalAmount).toLocaleString("en-IN")}`;
  ok(to(got) === "admin-phone,rep-phone" && got.every((m) => m.tab === "orders" && m.title === `New order, ${total}` && m.body === `#${order.orderNumber} for Shop A.`), "a new order: rep and admin are told for how much, its number and the shop", got);
  await buy([{ id: ids.la, quantity: 1 }, { id: ids.lb, quantity: 1 }]);
  got = (await sent()).filter((m) => m.type === "STAFF_NEW_ORDER" && m.to === "admin-phone");
  ok(got.length === 2 && ["Shop A", "Shop B"].every((name) => got.some((m) => m.body.endsWith(`for ${name}.`))), "a cart from two shops is two orders", got);

  // ---- Two phones, one of them signed out
  await register(here.token, here.id, "rep-phone-2");
  await buy([{ id: ids.la, quantity: 1 }]);
  got = (await sent()).filter((m) => m.type === "STAFF_NEW_ORDER");
  ok(to(got) === "admin-phone,rep-phone,rep-phone-2", "somebody signed in on two phones hears it on both", got);
  await signOut(here.token, here.id, "rep-phone-2");
  await buy([{ id: ids.la, quantity: 1 }]);
  got = (await sent()).filter((m) => m.type === "STAFF_NEW_ORDER");
  ok(to(got) === "admin-phone,rep-phone", "signing out on one leaves the other", got);
  await signOut(here.token, here.id, "rep-phone");
  await buy([{ id: ids.la, quantity: 1 }]);
  got = await sent();
  ok(to(got) === "admin-phone,shop-phone", "after signing out, the rep's phone stays quiet", got);
  await register(vA, ids.va, "admin-phone");
  await buy([{ id: ids.la, quantity: 1 }]);
  got = await sent();
  ok(to(got) === "admin-phone,shop-phone" && got.every((m) => m.type === "NEW_ORDER"), "a phone on which the shop signs in rings for the shop only", got);

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
