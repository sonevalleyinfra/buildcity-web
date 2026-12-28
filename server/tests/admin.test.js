// The admin can't delete what is still in use, and a saved setting is exactly what was sent.
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 400) : ""); } };

const req = async (method, url, { token, body } = {}) => {
  const r = await fetch(`${BASE}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, body: await r.json().catch(() => null) };
};

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const session = (sub, role, phone) => jwt.sign({ sub, role, phone, tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const admin = session(ids.admin, "ADMIN", "9999999999");
  const vendorA = session(ids.ua, "VENDOR", "9000000001");
  const c1 = session(ids.c1, "CUSTOMER", "8000000001");
  const master = await prisma.productMaster.findUnique({ where: { id: ids.mp }, include: { category: true } });
  const listing = (id) => prisma.vendorProduct.findUnique({ where: { id } });

  // ---- Who sees which listings
  const idsOf = (r) => r.body.map((l) => l.id);
  const anonymous = await req("GET", "/vendor/listings");
  ok(anonymous.status === 200 && idsOf(anonymous).includes(ids.la) && !idsOf(anonymous).includes(ids.laPending), "a visitor gets approved listings, not one under review", idsOf(anonymous));
  ok(!idsOf(await req("GET", "/vendor/listings", { token: c1 })).includes(ids.laPending), "a customer doesn't get a listing under review");
  ok(!idsOf(await req("GET", "/vendor/listings", { token: session(ids.ub, "VENDOR", "9000000002") })).includes(ids.laPending), "another shop doesn't get a listing under review");
  ok(idsOf(await req("GET", "/vendor/listings", { token: vendorA })).includes(ids.laPending), "the shop itself gets its listing under review");
  ok(idsOf(await req("GET", "/vendor/listings", { token: admin })).includes(ids.laPending), "the admin gets every listing");
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { isActive: false } });
  ok(!idsOf(await req("GET", "/vendor/listings")).includes(ids.la), "a visitor doesn't get a listing that is switched off");
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { isActive: true } });
  await prisma.vendor.update({ where: { id: ids.vb }, data: { status: "SUSPENDED" } });
  ok(!idsOf(await req("GET", "/vendor/listings")).includes(ids.lb), "a visitor doesn't get listings of a suspended shop");
  await prisma.vendor.update({ where: { id: ids.vb }, data: { status: "APPROVED" } });

  // ---- Deleting what is in use
  const cat = await req("DELETE", `/categories/${master.categoryId}`, { token: admin });
  ok(cat.status === 409 && /2 master products and 3 vendor listings/.test(cat.body.error), "a category in use can't be deleted, with counts", cat);
  ok((await prisma.productMaster.count()) === 2 && (await prisma.vendorProduct.count()) === 3, "its products and listings are still there");
  const mp = await req("DELETE", `/master-products/${ids.mp}`, { token: admin });
  ok(mp.status === 409 && /2 vendor listings/.test(mp.body.error) && !!(await listing(ids.la)), "a master product with listings can't be deleted", mp);
  const reg = await req("DELETE", `/regions/${ids.reg}`, { token: admin });
  ok(reg.status === 409 && /2 vendors/.test(reg.body.error), "a region with vendors can't be deleted", reg);
  const sub = await prisma.subCategory.create({ data: { name: "PPC", categoryId: master.categoryId } });
  await prisma.productMaster.update({ where: { id: ids.mp }, data: { subCategoryId: sub.id, subCategoryName: "PPC" } });
  const subDel = await req("DELETE", `/subcategories/${sub.id}`, { token: admin });
  ok(subDel.status === 409 && /1 master product/.test(subDel.body.error), "a sub-category in use can't be deleted", subDel);
  ok((await prisma.productMaster.findUnique({ where: { id: ids.mp } })).subCategoryId === sub.id, "its product keeps the sub-category");

  const empty = await req("POST", "/categories", { token: admin, body: { name: "Empty" } });
  const emptyMp = await req("POST", "/master-products", { token: admin, body: { name: "Unused", categoryId: empty.body.id, unit: "Bag", suggestedPrice: 10 } });
  ok((await req("DELETE", `/master-products/${emptyMp.body.id}`, { token: admin })).status === 200 && !(await prisma.productMaster.findUnique({ where: { id: emptyMp.body.id } })), "an unused master product is deleted");
  ok((await req("DELETE", `/categories/${empty.body.id}`, { token: admin })).status === 200 && !(await prisma.category.findUnique({ where: { id: empty.body.id } })), "an empty category is deleted");
  ok((await req("DELETE", "/categories/no-such-id", { token: admin })).status === 404, "deleting a category that isn't there is an error, not a success");

  // ---- Unit and names
  // The suggested price is optional, and a missing one never becomes a made-up price
  const noPrice = (await req("POST", "/master-products", { token: admin, body: { name: "No Price", categoryId: master.categoryId, unit: "Bag", suggestedPrice: null } })).body;
  ok(Number(noPrice.suggestedPrice) === 0, "a master product can be saved without a suggested price", noPrice);
  const unpriced = await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: noPrice.id, vendorId: ids.va, stockQty: 5 } });
  ok(unpriced.status === 400 && /selling price/.test(unpriced.body.error), "a listing without any price is refused, never sold at ₹100", unpriced);
  const own = await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: noPrice.id, vendorId: ids.va, price: 70, mrp: 80, stockQty: 5 } });
  ok(own.status === 201 && Number(own.body.price) === 70 && Number(own.body.mrp) === 80, "the shop's own price is used", own);
  const noMrp = await req("POST", "/vendor/listings", { token: admin, body: { masterProductId: noPrice.id, vendorId: ids.va, price: 70, stockQty: 5 } });
  ok(noMrp.status === 201 && Number(noMrp.body.mrp) === 70, "without an MRP no discount is made up", noMrp);
  await req("PATCH", `/master-products/${noPrice.id}`, { token: admin, body: { suggestedPrice: 90 } });
  const cleared = await req("PATCH", `/master-products/${noPrice.id}`, { token: admin, body: { suggestedPrice: 0 } });
  ok(Number(cleared.body.suggestedPrice) === 0, "a suggested price can be removed again", cleared);
  await prisma.vendorProduct.deleteMany({ where: { masterProductId: noPrice.id } });
  await prisma.productMaster.delete({ where: { id: noPrice.id } });
  const unit = await req("PATCH", `/master-products/${ids.mp}`, { token: admin, body: { unit: "kg" } });
  ok(unit.status === 409 && /unit can't be changed/i.test(unit.body.error) && (await listing(ids.la)).unit === "Bag", "the unit can't change while vendors have a price for it", unit);
  await prisma.productMaster.update({ where: { id: ids.mp }, data: { unit: "50 kg  Bag" } });
  ok((await req("PATCH", `/master-products/${ids.mp}`, { token: admin, body: { unit: "50 kg Bag", brand: "UltraTech" } })).status === 200, "other details still save with the same unit");
  await prisma.category.create({ data: { name: "Steel" } });
  const taken = await req("PATCH", `/categories/${master.categoryId}`, { token: admin, body: { name: "steel" } });
  ok(taken.status === 409 && /already exists/.test(taken.body.error), "two categories can't have the same name", taken);
  const renamed = await req("PATCH", `/categories/${master.categoryId}`, { token: admin, body: { name: "Cement & Concrete" } });
  ok(renamed.status === 200 && (await listing(ids.la)).categoryName === "Cement & Concrete" && (await listing(ids.laPending)).categoryName === "Cement & Concrete", "renaming a category renames it on its listings", renamed);

  // ---- Listings
  const edit = (token, id, body) => req("PATCH", `/vendor/listings/${id}`, { token, body });
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { stockQty: 7 } });
  ok((await edit(vendorA, ids.la, { price: 395 })).status === 200 && (await listing(ids.la)).stockQty === 7, "a price edit leaves the stock alone");
  await req("PATCH", `/vendor/listings/${ids.laPending}/status`, { token: admin, body: { approvalStatus: "REJECTED" } });
  await edit(vendorA, ids.laPending, { isActive: true });
  ok((await listing(ids.laPending)).approvalStatus === "REJECTED", "switching a rejected listing on doesn't resubmit it");
  const resent = await edit(vendorA, ids.laPending, { price: 880 });
  ok(resent.status === 200 && resent.body.approvalStatus === "PENDING_REVIEW" && resent.body.isActive === false, "a corrected rejected listing goes back to review", resent);
  await edit(vendorA, ids.la, { price: 390, approvalStatus: "PENDING_REVIEW" });
  ok((await listing(ids.la)).approvalStatus === "APPROVED", "an approved listing stays approved when edited");

  // ---- Region charge
  ok((await req("PATCH", `/regions/${ids.reg}`, { token: admin, body: { baseDeliveryCharge: "" } })).status === 400, "an empty delivery charge is refused");
  const free = await req("PATCH", `/regions/${ids.reg}`, { token: admin, body: { baseDeliveryCharge: 0 } });
  ok(free.status === 200 && Number(free.body.baseDeliveryCharge) === 0, "a delivery charge of 0 is saved");
  await req("PATCH", `/regions/${ids.reg}`, { token: admin, body: { baseDeliveryCharge: 49 } });

  // ---- A selling price can't be above the MRP
  const mrpOf = async (data) => prisma.vendorProduct.update({ where: { id: ids.la }, data });
  await mrpOf({ price: 390, mrp: 400, stockQty: 7 });
  const high = await edit(vendorA, ids.la, { price: 400.5 });
  ok(high.status === 400 && /400\.5.*MRP.*400/.test(high.body.error) && Number((await listing(ids.la)).price) === 390, "a price above the MRP is refused", high);
  ok((await edit(vendorA, ids.la, { mrp: 380 })).status === 400, "an MRP below the price is refused");
  ok((await edit(vendorA, ids.la, { price: 9.5, mrp: 10 })).status === 200 && Number((await listing(ids.la)).price) === 9.5, "a price in paise is saved");
  ok((await edit(vendorA, ids.la, { customPacks: { bulkEnabled: true, packs: [{ qty: 5, price: 60, mrp: 50, stock: 1 }] } })).status === 400, "a pack price above its MRP is refused");
  await mrpOf({ price: 390, mrp: 100 });
  ok((await edit(vendorA, ids.la, { stockQty: 8, price: 390 })).status === 200 && (await listing(ids.la)).stockQty === 8, "an old listing whose MRP is too low still saves its stock");
  await mrpOf({ mrp: null });
  ok((await edit(vendorA, ids.la, { stockQty: 9, price: 395 })).status === 200, "a listing without an MRP still saves");
  await mrpOf({ price: 390, stockQty: 50 });
  const add = (token, body) => req("POST", "/vendor/listings", { token, body: { masterProductId: ids.mp, vendorId: ids.va, stockQty: 1, ...body } });
  const rowsBefore = await prisma.vendorProduct.count();
  ok((await add(vendorA, { price: 500, mrp: 450 })).status === 400, "a vendor can't add a product priced above its MRP");
  await prisma.productMaster.update({ where: { id: ids.mp }, data: { mrp: 450 } });
  const byStaff = await add(admin, { price: 500 });
  ok(byStaff.status === 400 && /MRP/.test(byStaff.body.error) && (await prisma.vendorProduct.count()) === rowsBefore, "staff can't add one above the product's MRP", byStaff);
  await prisma.productMaster.update({ where: { id: ids.mp }, data: { mrp: 0 } });

  // ---- A shop waiting for approval
  const phone = "9000000077";
  const shop = await req("POST", "/vendors", { token: admin, body: { shopName: "New Shop", ownerName: "New", phone, password: "Str0ng-Pass#77", regionName: "Varanasi", status: "PENDING" } });
  const signIn = (password) => req("POST", "/auth/vendor/login", { body: { phone, password } });
  const waiting = await signIn("Str0ng-Pass#77");
  ok(waiting.status === 403 && waiting.body.code === "PENDING_APPROVAL" && /waiting for approval/.test(waiting.body.error) && !waiting.body.token, "the right password says the shop is waiting for approval", waiting);
  const guess = await signIn("Wrong-Pass#1");
  ok(guess.status === 401 && guess.body.error === "Invalid mobile number or password.", "a wrong password says nothing about the application", guess);
  await prisma.vendor.update({ where: { id: shop.body.id }, data: { status: "APPROVED" } });
  ok((await signIn("Str0ng-Pass#77")).status === 200, "an approved shop signs in");

  // ---- Wallet settings: 0 is a real value
  const before = (await req("GET", "/settings/wallet")).body;
  const zero = { maxWalletUsageFlat: 0, maxWalletUsagePercent: 0, referrerReward: 0, freeDeliveryMinAmount: 0 };
  const saved = await req("PUT", "/admin/wallet-settings", { token: admin, body: zero });
  const now = (await req("GET", "/settings/wallet")).body;
  ok(saved.status === 200 && Object.keys(zero).every((k) => Number(now[k]) === 0) && now.cashbackValue === before.cashbackValue, "zeros are saved and the rest is untouched", now);
  await prisma.user.update({ where: { id: ids.c2 }, data: { walletBalance: 500 } });
  await prisma.walletTransaction.create({ data: { userId: ids.c2, amount: 500, type: "ADMIN_ADJUST", description: "Test" } });
  const buy = (token, extra = {}) => req("POST", "/orders/checkout", { token, body: { items: [{ id: ids.la, name: "Cement Bag", quantity: 1 }], regionId: ids.reg, address: { street: "12 Test Road", pincode: "221005" }, ...extra } });
  const order = await buy(session(ids.c2, "CUSTOMER", "8000000002"), { useWallet: true, walletDiscount: 50 });
  ok(order.status === 201 && Number(order.body.order.walletDiscount) === 0 && Number(order.body.order.deliveryFee) === 0, "wallet limit 0 takes nothing; free delivery from ₹0 charges no delivery", order.body);
  const bad = await req("PUT", "/admin/wallet-settings", { token: admin, body: { cashbackValue: "" } });
  ok(bad.status === 400 && /Cashback/.test(bad.body.error), "an empty amount is refused, not saved as 0", bad);
  await req("PUT", "/admin/wallet-settings", { token: admin, body: Object.fromEntries(Object.keys(zero).map((k) => [k, before[k]])) });

  for (const [key, label] of [["cashbackValue", "Cashback"], ["referrerReward", "Referral reward"], ["maxWalletUsagePercent", "Wallet use per order"]]) {
    const over = await req("PUT", "/admin/wallet-settings", { token: admin, body: { [key]: 150 } });
    ok(over.status === 400 && over.body.error === `${label} can't be more than 100%.`, `${key} above 100% is refused`, over);
  }
  ok(Number((await req("GET", "/settings/wallet")).body.cashbackValue) === Number(before.cashbackValue), "a refused percentage changes nothing");
  ok((await req("PUT", "/admin/wallet-settings", { token: admin, body: { maxWalletUsagePercent: 100 } })).status === 200, "100% is allowed");
  await req("PUT", "/admin/wallet-settings", { token: admin, body: { maxWalletUsagePercent: before.maxWalletUsagePercent } });

  // ---- Coupons: only the ones in the database
  await prisma.coupon.deleteMany({});
  await req("PATCH", `/regions/${ids.reg}`, { token: admin, body: { isActive: true } }); // clears the catalogue cache
  ok((await req("GET", "/public-catalog")).body.coupons.length === 0, "no coupons in the database: customers see none");
  ok((await buy(c1, { couponCode: "BUILDCITY100" })).status === 400, "an old built-in coupon code is not valid");
  const coupon = (body) => req("POST", "/coupons", { token: admin, body: { code: "DIWALI", discountAmount: 50, minOrder: 0, ...body } });
  ok((await coupon({ expiryDate: "2020-01-01" })).status === 400, "a coupon that has already ended is refused");
  const made = await coupon({ expiryDate: "" });
  ok(made.status === 201 && made.body.expiryDate === null && Number(made.body.minOrder) === 0, "no end date and no minimum are kept as sent", made);
  ok((await coupon({})).status === 409, "the same code twice is refused");
  const raised = (await req("PATCH", `/coupons/${made.body.id}`, { token: admin, body: { discountAmount: 75, minOrder: 900 } })).body;
  ok(raised.title === "Flat ₹75 OFF" && raised.desc === "Valid on orders above ₹900", "the automatic title and terms follow the new amounts", raised);
  ok((await req("PATCH", `/coupons/${made.body.id}`, { token: admin, body: { expiryDate: "2020-01-01" } })).status === 400, "an edit to a past date is refused");
  await prisma.coupon.update({ where: { id: made.body.id }, data: { expiryDate: "2020-01-01", isActive: false } });
  ok((await req("PATCH", `/coupons/${made.body.id}`, { token: admin, body: { isActive: true } })).status === 400, "an ended coupon can't be switched on without a new date");
  ok((await req("DELETE", `/coupons/${made.body.id}`, { token: admin })).status === 200 && (await req("DELETE", `/coupons/${made.body.id}`, { token: admin })).status === 404, "deleting a coupon works once, then says it isn't there");
  ok((await req("DELETE", "/banners/no-such-id", { token: admin })).status === 404, "deleting a banner that isn't there is an error");

  // ---- Deleting a customer
  const address = await prisma.address.create({ data: { userId: ids.c1, regionId: ids.reg, fullName: "Cust One", phone: "8000000001", street: "12 Lanka", pincode: "221005" } });
  const spare = await prisma.address.create({ data: { userId: ids.c1, regionId: ids.reg, fullName: "Cust One", phone: "8000000001", street: "1 Assi", pincode: "221005" } });
  await prisma.order.update({ where: { id: ids.orderB }, data: { addressId: address.id } });
  // A customer who only signed up, so the totals differ
  const bare = await prisma.user.create({ data: { name: "Only Signed Up", phone: "8000000099", role: "CUSTOMER" } });
  const synced = (await req("GET", "/cloud-sync", { token: admin })).body;
  const row = synced.users.find((u) => u.id === ids.c1);
  ok(row?._count.orders === 1 && row.addresses.length === 1 && row.addresses[0].street === "1 Assi", "the customer list has the order count and the newest address", row);
  ok(synced.usersPage.customers === 3 && synced.usersPage.withAddress === 2 && synced.usersPage.withOrders === 2, "the totals count every customer", synced.usersPage);
  await prisma.user.delete({ where: { id: bare.id } });
  const open = await req("DELETE", `/users/${ids.c1}`, { token: admin });
  ok(open.status === 409 && /1 open order\b/.test(open.body.error), "a customer with an open order can't be deleted", open);
  ok((await prisma.user.findUnique({ where: { id: ids.c1 } }))?.phone === "8000000001" && !!(await prisma.order.findUnique({ where: { id: ids.orderB } })), "nothing changed");
  await prisma.order.update({ where: { id: ids.orderB }, data: { status: "DELIVERED" } });
  await prisma.orderReturn.create({ data: { orderId: ids.orderB, customerPhone: "8000000001", customerName: "Cust One", returnAmount: 10, netRefundCash: 10, returnItems: [] } });
  const gone = await req("DELETE", `/users/${ids.c1}`, { token: admin });
  const kept = await prisma.order.findUnique({ where: { id: ids.orderB }, include: { items: true, returns: true, address: true, customer: true } });
  ok(gone.status === 200 && kept?.items.length === 1 && kept.returns.length === 1 && Number(kept.totalAmount) === 459, "the past order, its items and its return are kept", gone);
  ok(kept && !JSON.stringify(kept).includes("8000000001") && !JSON.stringify(kept).includes("Cust One") && !JSON.stringify(kept).includes("Lanka"), "nothing on them says who the customer was", kept);
  ok(!(await prisma.address.findUnique({ where: { id: spare.id } })), "an address without orders is deleted");
  const list = await req("GET", "/users", { token: admin });
  ok(!list.body.some((u) => u.id === ids.c1), "a deleted customer is not in the list");
  ok((await req("GET", "/users/me", { token: c1 })).status === 401 && (await buy(c1)).status === 401, "their old session can't be used or order");
  ok(!!(await prisma.user.create({ data: { phone: "8000000001" } })), "the number can register again");
  ok((await req("DELETE", `/users/${ids.ua}`, { token: admin })).status === 403, "a vendor account can't be deleted as a customer");

  console.log(`\nadmin: ${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
