// Launch safety against the running API: password reset, OTP guessing, catalogue, sessions, checkout during a database
// problem, wallet debits and reviews. A "database problem" is a table that is renamed for a moment.
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { hashOtp } = require("../src/otp");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
const NEW_PASSWORD = "Fresh-Pass#2027";
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 300) : ""); } };
const req = async (method, p, { token, body, id } = {}) => {
  const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(id ? { "X-Request-Id": id } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j, cache: r.headers.get("x-cache") };
};
const addOtp = (phone, code = "123456") => prisma.oTPVerification.create({ data: { phone, otp: hashOtp(phone, code), expiresAt: new Date(Date.now() + 600000) } });
const otps = (phone) => prisma.oTPVerification.findMany({ where: { phone } });
const customer = async (phone) => {
  await addOtp(phone);
  return (await req("POST", "/auth/otp/verify", { body: { phone, otp: "123456" } })).body.token;
};
const login = async (phone, password) => (await req("POST", "/auth/vendor/login", { body: { phone, password } })).body.token;
const reset = (phone, otp = "123456") => req("POST", "/auth/vendor/forgot-password", { body: { phone, otp, newPassword: NEW_PASSWORD } });
const askReset = (phone) => req("POST", "/auth/otp/request", { body: { phone, type: "forgot_password" } });
const userOf = (phone) => prisma.user.findUnique({ where: { phone } });
async function without(table, work) {
  await prisma.$executeRawUnsafe(`ALTER TABLE ${table} RENAME TO ${table}_away`);
  try { return await work(); } finally { await prisma.$executeRawUnsafe(`ALTER TABLE ${table}_away RENAME TO ${table}`); }
}
// Signs a token with exactly these claims
function sign(claims) {
  return require("jsonwebtoken").sign(claims, process.env.JWT_SECRET.trim(), { expiresIn: "15d" });
}

// Who may order, how much, and what an answer may tell
async function customersOnly(ids) {
  const phone = "8000007701";
  await addOtp(phone);
  const signUp = await req("POST", "/auth/otp/verify", { body: { phone, otp: "123456", name: "x".repeat(500) } });
  const token = signUp.body.token;
  const me = await userOf(phone);
  ok(signUp.status === 200 && !JSON.stringify(signUp.body).includes('"password"') && me.name === "Customer 7701", "OTP login: no password field, and a name that can't be used is left out", signUp.body);
  await prisma.user.update({ where: { id: me.id }, data: { name: "Asha Devi", referralCode: "ASHA7701" } });
  const code = await req("POST", "/wallet/validate-code", { body: { code: "asha7701" } });
  ok(code.body.valid === true && !/Asha|8000007701/.test(JSON.stringify(code.body)), "referral code: valid, without the customer's name", code.body);

  const place = { fullName: "Asha Devi", street: "12 Limit Road", pincode: "221005" };
  const order = (address, more = {}, who = token) => req("POST", "/orders/checkout", { token: who, body: { items: [{ id: ids.la, quantity: 1 }], regionId: ids.reg, address, ...more } });
  const refused = async (name, answer, pattern, status = 400) => {
    const r = await answer;
    ok(r.status === status && pattern.test(r.body.error) && (await prisma.order.count({ where: { customerId: me.id } })) === 0, `checkout: ${name}`, r);
  };
  await refused("a new address needs a pincode", order({ ...place, pincode: "" }), /pincode/i);
  await refused("and a street", order({ ...place, street: "" }), /address/i);
  await refused("a very long address is refused", order({ ...place, street: "x".repeat(301) }), /shorter/);
  await refused("a key with other signs is refused", order(place, { idempotencyKey: "a%b" }), /could not be read/);
  const partner = sign({ sub: (await userOf("9000000001")).id, role: "VENDOR", phone: "9000000001", tv: (await userOf("9000000001")).tokenVersion });
  ok((await order(place, {}, partner)).status === 403, "checkout: only customers order");

  const most = Number(process.env.MAX_WAITING_ORDERS);
  await prisma.order.createMany({ data: Array.from({ length: most }, () => ({ customerId: me.id, totalAmount: 1, status: "PENDING" })) });
  const full = await order(place);
  ok(full.status === 429 && /haven't accepted/.test(full.body.error), "checkout: too many orders without an answer from a shop", full.body);
  await prisma.order.updateMany({ where: { customerId: me.id }, data: { status: "CANCELLED" } });
  const placed = await order(place);
  ok(placed.status === 201, "checkout: open again once they are settled", placed.body);
  await prisma.order.deleteMany({ where: { customerId: me.id, status: "CANCELLED" } });
}

async function passwordReset(ids) {
  // ADMIN on the shared number, and an ADMIN / customer / suspended vendor on test numbers
  const hash = (await userOf("9999999999")).password;
  await addOtp("9999999999");
  const admin = await reset("9999999999");
  ok(admin.status === 401 && (await userOf("9999999999")).password === hash, "reset: the admin password can't be reset with a correct OTP", admin);

  const add = (phone, role, status) => prisma.user.create({ data: { phone, name: role, role, password: "old", ...(status ? { status } : {}) } });
  await add("1000070001", "ADMIN");
  await add("1000070002", "CUSTOMER");
  const shop = async (phone, status) => {
    const u = await add(phone, "VENDOR");
    await prisma.vendor.create({ data: { userId: u.id, shopName: phone, ownerName: "V", phone, password: "old", regionId: ids.reg, status } });
  };
  await shop("1000070003", "SUSPENDED");
  await shop("1000070004", "APPROVED");
  for (const phone of ["1000070001", "1000070002", "1000070003"]) {
    await askReset(phone);
    ok((await otps(phone)).length === 0, `reset: no OTP is sent to ${phone}`);
    await addOtp(phone);
    const r = await reset(phone);
    ok(r.status === 401 && (await userOf(phone)).password === "old", `reset: ${phone} can't be reset with a correct OTP`, r);
  }
  const suspended = await askReset("1000070003"), live = await askReset("1000070004");
  ok(suspended.status === live.status && Object.keys(suspended.body).join() === Object.keys(live.body).join(), "reset: a suspended partner is not revealed", { suspended, live });
  const cust = await askReset("1000070002"), none = await askReset("1000070009");
  ok(JSON.stringify(cust) === JSON.stringify(none), "reset: a customer number answers like an unknown one", { cust, none });
  ok((await otps("1000070004")).length === 1, "reset: an active vendor gets an OTP");
  const done = await reset("1000070004", "654321");
  ok(done.status === 200 && !!(await login("1000070004", NEW_PASSWORD)), "reset: an active vendor can reset and log in", done);
}

async function otpGuessing() {
  const P = "9000000002";
  await addOtp(P);
  const burst = await Promise.all(Array.from({ length: 10 }, (_, i) => reset(P, String(200000 + i))));
  const row = (await otps(P))[0];
  ok(burst.every((r) => r.status === 401) && row && row.attempts === 5, "guessing: 10 guesses at once use 5 attempts, not more", { st: burst.map((r) => r.status), a: row && row.attempts });
  ok((await reset(P)).status === 429, "guessing: password reset is rate limited");

  const R = "1000070020";
  await addOtp(R);
  const reg = (otp) => req("POST", "/auth/vendor/register", { body: { shopName: "Guess", ownerName: "G", phone: R, password: NEW_PASSWORD, districtName: "Varanasi", otp } });
  await Promise.all(Array.from({ length: 10 }, (_, i) => reg(String(200000 + i))));
  const rRow = (await otps(R))[0];
  ok(rRow && rRow.attempts === 5 && !(await userOf(R)), "guessing: partner registration has the same limit", rRow && rRow.attempts);
  ok((await reg("123456")).status === 429, "guessing: partner registration is rate limited");

  // A late SMS still works after a new code was requested
  const L = "8100070001";
  await addOtp(L, "111111");
  await addOtp(L, "222222");
  const first = await req("POST", "/auth/otp/verify", { body: { phone: L, otp: "111111" } });
  const again = await req("POST", "/auth/otp/verify", { body: { phone: L, otp: "222222" } });
  ok(first.status === 200 && again.status === 401, "OTP: the earlier code still works, and one login uses up all codes", [first.status, again.status]);
}

// The team approves a shop from the list on its dashboard, often while the shop is on the phone
async function newShop(admin) {
  const phone = "1000070030";
  const shops = async () => (await req("GET", "/cloud-sync", { token: admin })).body.vendors.filter((v) => v.phone === phone);
  const before = await shops(), catalogueBefore = (await req("GET", "/public-catalog")).status;
  await addOtp(phone);
  const made = await req("POST", "/auth/vendor/register", { body: { shopName: "Ghat Traders", ownerName: "Suresh Gupta", phone, password: NEW_PASSWORD, districtName: "Varanasi", address: "Near Shiv Mandir, Lanka", otp: "123456" } });
  const [shop] = await shops();
  ok(made.status === 201 && before.length === 0 && shop?.status === "PENDING" && shop.addedByDr === "Self-Register: Near Shiv Mandir, Lanka", "new shop: on the admin's list at once, waiting, with its address", { made: made.status, before, shop });
  ok(catalogueBefore === 200 && (await req("GET", "/public-catalog")).cache === "HIT", "new shop: customers' catalogue stays as it was");
}

async function catalogue(ids, admin, cust) {
  const get = () => req("GET", "/public-catalog");
  const price = (r) => Number(r.body.listings?.find((l) => l.id === ids.la)?.price);
  await get();
  await req("POST", "/does-not-exist", { body: {} });
  await req("POST", "/wallet/validate-code", { body: { code: "x" } });
  ok((await get()).cache === "HIT", "catalogue: an anonymous POST doesn't clear it");
  await req("POST", "/does-not-exist", { token: cust, body: {} });
  await req("PATCH", `/vendor/listings/${ids.la}`, { token: admin, body: { price: -1 } });
  ok((await get()).cache === "HIT", "catalogue: a failed change doesn't clear it");
  await req("PATCH", `/vendor/listings/${ids.la}`, { token: admin, body: { price: 444 } });
  ok(price(await get()) === 444, "catalogue: a price change shows at once");

  const during = await without("vendor_products", async () => {
    await req("POST", "/categories", { token: admin, body: { name: "Sand" } });
    return get();
  });
  ok(during.status === 200 && during.cache === "STALE" && price(during) === 444, "catalogue: a failed read serves the last good copy, not an empty shop", { s: during.status, c: during.cache, n: during.body.listings?.length });
  await req("POST", "/categories", { token: admin, body: { name: "Bricks" } });
  const after = await get();
  ok(after.body.listings.length > 0 && after.body.categories.some((c) => c.name === "Bricks"), "catalogue: complete again right after");
}

async function sessionsAndHiccups(ids, admin, cust) {
  const vendor = await login("9000000001", "vendorA123");
  const work = (token) => req("GET", "/cloud-sync", { token });
  const claims = { sub: ids.ua, phone: "9000000001", role: "VENDOR" };
  ok((await work(sign(claims))).status === 200, "sessions: an old token without a version keeps working");
  await addOtp("9000000001");
  ok((await reset("9000000001")).status === 200, "sessions: vendor resets the password");
  const oldWork = await work(vendor), oldMe = await req("GET", "/users/me", { token: vendor });
  ok(oldWork.status === 401 && oldMe.status === 401 && !oldMe.body.token, "sessions: the reset ends the old session, /users/me gives no new token", [oldWork.status, oldMe.status]);
  const fresh = await login("9000000001", NEW_PASSWORD);
  ok((await work(fresh)).status === 200 && (await req("GET", "/users/me", { token: fresh })).status === 200, "sessions: the new login works at once");

  // Admin sets a new vendor password: same effect
  await req("PATCH", `/vendors/${ids.va}`, { token: admin, body: { password: "Admin-Set#2027" } });
  ok((await work(fresh)).status === 401, "sessions: a password set by the admin ends the vendor's session");

  // Customers: a different version on the user must not log them out
  await prisma.user.update({ where: { id: ids.c1 }, data: { tokenVersion: 7 } });
  ok((await req("GET", "/users/me", { token: cust })).status === 200, "sessions: a customer whose version differs stays logged in");

  const order = { items: [{ id: ids.lb, quantity: 1 }], address: { street: "9 Ghat Road", fullName: "C", phone: "8000000001", pincode: "221001" }, regionId: ids.reg };
  const checkout = () => req("POST", "/orders/checkout", { token: cust, body: order });
  const count = () => prisma.order.count({ where: { customerId: ids.c1 } });
  const before = await count();
  const noUsers = await without("users", async () => [await checkout(), await req("GET", "/users/me", { token: cust }), await req("GET", "/cart", { token: cust }), await req("PUT", "/users/profile", { token: cust, body: { name: "Asha Devi" } })]);
  ok(noUsers.every((r) => r.status >= 500 && !r.body.invalidSession), "database problem: a customer gets a 5xx, never a logout", noUsers.map((r) => r.status));
  await req("POST", "/categories", { token: admin, body: { name: "Paint" } }); // clears the cached region list
  const noRegions = await without("regions", checkout);
  const noAddress = await without("addresses", checkout);
  ok(noRegions.status >= 500 && noAddress.status >= 500 && (await count()) === before, "database problem: no order without an address", [noRegions.status, noAddress.status]);
  const fine = await checkout();
  ok(fine.status === 201 && !!(await prisma.order.findUnique({ where: { id: fine.body.order.id } })).addressId, "database back: the order goes through with its address", fine.status);
  return fine.body.order.id;
}

async function walletAndReviews(ids, admin, cust, orderId) {
  const adjust = (action, amount) => req("POST", "/admin/wallet-adjust", { token: admin, body: { userId: ids.c2, action, amount, reason: "test" } });
  const ledger = async () => Number((await prisma.walletTransaction.aggregate({ where: { userId: ids.c2 }, _sum: { amount: true } }))._sum.amount);
  await adjust("CREDIT", 100);
  const over = await adjust("DEBIT", 500);
  ok(over.status === 400 && /only ₹100/.test(over.body.error) && (await ledger()) === 100, "wallet: a debit above the balance is refused", over);
  const both = await Promise.all([adjust("DEBIT", 80), adjust("DEBIT", 80)]);
  ok(both.map((r) => r.status).sort().join() === "200,400" && (await ledger()) === 20, "wallet: two debits at once can't go below zero", both.map((r) => r.status));

  // A balance read starts, 5 is spent meanwhile, then the read finishes: it must not put the old balance back
  const { readWalletBalance } = require("../src/walletAdjust");
  const column = async () => Number((await prisma.user.findUnique({ where: { id: ids.c2 } })).walletBalance);
  await prisma.user.update({ where: { id: ids.c2 }, data: { walletBalance: 999 } });
  let spent = false;
  const slow = new Proxy(prisma, {
    get: (db, key) => key !== "$transaction" ? db[key] : async (...args) => {
      if (!spent) { spent = true; await adjust("DEBIT", 5); }
      return db.$transaction(...args);
    },
  });
  ok((await readWalletBalance(slow, ids.c2)) === 15 && (await column()) === 15 && spent, "wallet: reading the balance never writes back an older one", await column());
  await adjust("CREDIT", 5);

  const again = (id, amount = 5) => req("POST", "/admin/wallet-adjust", { token: admin, id, body: { userId: ids.c2, action: "CREDIT", amount, reason: "test" } });
  const sent = crypto.randomUUID();
  const same = [...(await Promise.all([again(sent), again(sent)])), await again(sent)];
  ok(same.every((r) => r.status === 200 && r.body.newBalance === 25) && (await ledger()) === 25, "sent again: a wallet credit with the same id is added once", same);
  ok(same.filter((r) => r.body.repeated).length === 2, "sent again: a repeat says that nothing was added", same.map((r) => r.body.repeated));
  await again(crypto.randomUUID());
  ok((await ledger()) === 30, "sent again: the same credit with a new id is a new credit");
  const failed = crypto.randomUUID();
  const down = await without("users", () => again(failed));
  ok(down.status >= 500 && (await again(failed)).status === 200 && (await ledger()) === 35, "sent again: after a server error the change can still be made", down.status);

  const review = (over2 = {}) => req("POST", "/reviews", { token: cust, body: { productId: ids.lb, rating: 4, comment: "Good", name: "Fake Name", ...over2 } });
  const early = await review();
  ok(early.status === 403 && /after it has been delivered/.test(early.body.error), "reviews: not before delivery", early);
  await prisma.order.update({ where: { id: orderId }, data: { status: "DELIVERED" } });
  const twice = await Promise.all([review(), review()]);
  const saved = twice.find((r) => r.status === 201);
  const name = (await prisma.user.findUnique({ where: { id: ids.c1 } })).name;
  ok(twice.map((r) => r.status).sort().join() === "201,409" && saved.body.name === name, "reviews: one per customer, under the account's name", twice);
  ok((await review({ productId: ids.la })).status === 409, "reviews: the same product at another shop is the same product");
  ok((await review({ productId: crypto.randomUUID() })).status === 404, "reviews: unknown product refused");
}

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const admin = await login("9999999999", "admin123");
  const cust = await customer("8000000001");
  await passwordReset(ids);
  await otpGuessing();
  await newShop(admin);
  await catalogue(ids, admin, cust);
  const orderId = await sessionsAndHiccups(ids, admin, cust);
  await walletAndReviews(ids, admin, cust, orderId);

  await customersOnly(ids);

  // The script signs out open admin sessions
  execFileSync("node", [path.join(__dirname, "../scripts/setAdminPassword.js"), NEW_PASSWORD], { stdio: "ignore" });
  const next = await login("9999999999", NEW_PASSWORD);
  ok((await req("GET", "/drs", { token: next })).status === 200, "setAdminPassword: the new login works at once");
  await req("POST", "/categories", { token: next, body: { name: "Pipes" } });
  ok((await req("GET", "/drs", { token: admin })).status === 401, "setAdminPassword: the old admin session has ended");

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
