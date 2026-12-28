// A new customer verifies the OTP first and gives a name later: the onboarding form, its referral code, and the name
// every order needs.
const path = require("path");
const { execFileSync } = require("child_process");
const jwt = require("jsonwebtoken");
const { PrismaClient } = require("@prisma/client");
const { hashOtp } = require("../src/otp");
const { realName, nameError } = require("../src/customerName");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 300) : ""); } };
const req = async (method, p, { token, body } = {}) => {
  const r = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const signUp = async (phone, extra = {}) => {
  await prisma.oTPVerification.create({ data: { phone, otp: hashOtp(phone, "123456"), expiresAt: new Date(Date.now() + 600000) } });
  const { body } = await req("POST", "/auth/otp/verify", { body: { phone, otp: "123456", ...extra } });
  return { token: body.token, user: body.user };
};
const fill = (token, body) => req("POST", "/users/onboarding", { token, body });
const userOf = (phone) => prisma.user.findUnique({ where: { phone } });

(async () => {
  const placeholders = [null, "", " ", "A", "Customer", "customer 1234", "Customer1234", "Verified Customer", "User 12", 42, {}];
  ok(placeholders.every((n) => realName(n) === "" && nameError(n)), "names: empty and placeholder names are not names", placeholders.map(realName));
  ok(["Ramesh Kumar", "मोहम्मद इरफ़ान", "A. D'Souza-Rao", "Customer Singh"].every((n) => realName(n) === n && !nameError(n)), "names: real names pass, Hindi too");
  ok(realName("  Ramesh   Kumar ") === "Ramesh Kumar" && nameError("<b>Ram</b>") && nameError("R".repeat(61)), "names: spaces tidied, markup and very long names refused");

  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const friend = await signUp("8000000001");
  const code = (await userOf("8000000001")).referralCode;

  const a = await signUp("8000000011");
  ok(a.user.name === "Customer 0011" && !!a.token, "a new number verifies the OTP without a name", a.user);
  ok((await req("POST", "/users/onboarding", { body: { name: "No Login" } })).status === 401, "onboarding needs a login");
  const shop = await userOf("9000000001");
  const vendor = jwt.sign({ sub: shop.id, role: "VENDOR", phone: shop.phone, tv: shop.tokenVersion }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  ok((await fill(vendor, { name: "A Vendor" })).status === 403, "onboarding is for customers only");
  for (const name of ["", "Customer 0011", "<script>"]) {
    const r = await fill(a.token, { name });
    ok(r.status === 400 && r.body.field === "name", `onboarding refuses the name "${name}"`, r);
  }

  const item = [{ id: ids.lb, quantity: 1 }];
  const address = { street: "9 Ghat Road, Assi", phone: "8000000011", pincode: "221005" };
  const buy = (token, extra = {}, addr = address) => req("POST", "/orders/checkout", { token, body: { items: item, regionId: ids.reg, address: addr, ...extra } });
  const orders = async (phone) => prisma.order.findMany({ where: { customer: { phone } }, include: { address: true }, orderBy: { createdAt: "asc" } });
  for (const addr of [address, { ...address, fullName: "Customer 0011" }, { ...address, fullName: "Customer" }]) {
    const r = await buy(a.token, {}, addr);
    ok(r.status === 400 && r.body.code === "DETAILS_REQUIRED", `no order without a name (address name ${addr.fullName})`, r);
  }
  ok((await orders("8000000011")).length === 0, "and nothing was ordered");

  const wrong = await fill(a.token, { name: "Asha Devi", referralCode: "NOPE99" });
  ok(wrong.status === 400 && wrong.body.field === "referralCode" && (await userOf("8000000011")).name === "Customer 0011", "an unknown referral code saves nothing, so it can be corrected", wrong);
  const own = await fill(a.token, { name: "Asha Devi", referralCode: (await userOf("8000000011")).referralCode });
  ok(own.status === 400, "a customer's own code is refused", own);
  const b = await signUp("8000000012");
  const later = await fill(a.token, { name: "Asha Devi", referralCode: (await userOf("8000000012")).referralCode });
  ok(later.status === 400, "a code of someone who joined later is refused, so two accounts can't refer each other", later);

  await prisma.address.create({ data: { userId: a.user.id, regionId: ids.reg, fullName: "Customer 0011", phone: "8000000011", street: address.street, city: "Varanasi", state: "Uttar Pradesh", pincode: "221001" } });
  const good = await fill(a.token, { name: "  Asha   Devi ", referralCode: ` ${code.toLowerCase()} ` });
  const saved = await userOf("8000000011");
  ok(good.status === 200 && good.body.user.name === "Asha Devi" && !("password" in good.body.user) && saved.name === "Asha Devi" && saved.referredBy === friend.user.id, "name and referral code are saved", good);
  const again = await fill(a.token, { name: "Asha Devi", referralCode: code });
  ok(again.status === 400 && again.body.field === "referralCode", "a second referral code is refused", again);

  const placed = await buy(a.token);
  const [order] = await orders("8000000011");
  ok(placed.status === 201 && order?.address?.fullName === "Asha Devi", "the order now goes through, and the shop sees the name", { s: placed.status, b: placed.body?.error, n: order?.address?.fullName });

  const named = await buy(b.token, {}, { street: "12 Lanka Road, BHU", phone: "8000000012", fullName: "Site Manager", pincode: "221005" });
  ok(named.status === 201 && (await orders("8000000012"))[0]?.address?.fullName === "Site Manager", "a name on the delivery address is enough (app versions already installed)", named.body?.error);
  const ordered = await fill(b.token, { name: "Bina", referralCode: code });
  ok(ordered.status === 400 && ordered.body.field === "referralCode" && (await fill(b.token, { name: "Bina" })).status === 200, "after an order a code is refused, a name is not", ordered);

  const old = await signUp("8000000013", { name: "Old App", referralCode: code });
  const oldUser = await userOf("8000000013");
  ok(old.user.name === "Old App" && oldUser.referredBy === friend.user.id, "installed apps can still send name and code with the OTP", oldUser);

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
