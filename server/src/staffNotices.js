// What the district's rep and the admin are told, and what a shop hears back from them: a push to every phone on which
// they are signed in to the partner app. A notice that fails is logged and never undoes or blocks what it is about.
const { canonicalDistrict } = require("./drScope");
const { orderLabel } = require("./orderNumber");
const push = require("./pushService");

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const products = (n) => (n === 1 ? "1 product" : `${n} products`);

// A rep's or the admin's own phone is kept beside the shops' phones, under a name no shop can have
const staffDevice = (userId) => `staff:${userId}`;

// The reps who look after this district today, and the admin
async function staffFor(prisma, regionId) {
  const [region, reps, admins] = await Promise.all([
    prisma.region.findUnique({ where: { id: String(regionId || "") }, select: { name: true } }),
    prisma.dR.findMany({
      where: { disabledAt: null, status: { equals: "ACTIVE", mode: "insensitive" } },
      select: { userId: true, regionId: true, region: { select: { name: true } } },
    }),
    prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } }),
  ]);
  const district = canonicalDistrict(region?.name);
  const own = reps.filter((r) => r.regionId === regionId || (district && canonicalDistrict(r.region?.name) === district));
  return [...new Set([...own.map((r) => r.userId), ...admins.map((a) => a.id)])];
}

// tab: the screen of the dashboard that a tap opens
async function tellStaff(prisma, regionId, { type, title, body, tab }) {
  try {
    const people = await staffFor(prisma, regionId);
    await Promise.all(people.map((userId) => push.sendPartnerPush({ ownerId: staffDevice(userId), kind: "staff_notice", title, body, data: { type, tab } })));
  } catch (e) {
    console.warn(`Staff notice ${type} note:`, e.message);
  }
}

// Several of a kind in a row (a shop adds ten products) make one message, sent when it has been quiet for a while
const QUIET_MS = Number(process.env.NOTICE_QUIET_MS) || 2 * 60 * 1000;
const waiting = new Map();
function onceQuiet(key, send) {
  const { timer, since = Date.now() } = waiting.get(key) || {};
  clearTimeout(timer);
  const next = setTimeout(() => {
    waiting.delete(key);
    send().catch((e) => console.warn(`Notice ${key} note:`, e.message));
  }, Math.max(0, Math.min(QUIET_MS, since + 5 * QUIET_MS - Date.now())));
  next.unref();
  waiting.set(key, { timer: next, since });
}

// order: with its number, total and items; shop: the vendor row
const noticeNewOrder = (prisma, order, shop) =>
  tellStaff(prisma, shop.regionId, { type: "STAFF_NEW_ORDER", tab: "orders", title: `New order, ${rupees(order.totalAmount)}`, body: `${orderLabel(order)} for ${shop.shopName}.` });

const noticeNewShop = (prisma, shop) =>
  tellStaff(prisma, shop.regionId, { type: "STAFF_NEW_SHOP", tab: "vendors", title: "A new shop wants to sell", body: `${shop.shopName} waits for your approval. Call the owner first.` });

function noticeProductWaiting(prisma, shop) {
  onceQuiet(`review:${shop.id}`, async () => {
    const count = await prisma.vendorProduct.count({ where: { vendorId: shop.id, approvalStatus: "PENDING_REVIEW" } });
    if (count === 0) return; // somebody was quicker
    await tellStaff(prisma, shop.regionId, {
      type: "STAFF_PRODUCT_WAITING", tab: "listings", title: `${shop.shopName}: ${products(count)} to review`,
      body: `Customers see ${count === 1 ? "it" : "them"} once you approve ${count === 1 ? "it" : "them"}.`,
    });
  });
}

// The phone was saved with the sign-up, so the owner needn't try again and again whether the shop is open
const noticeShopApproved = (shop) =>
  push.sendPartnerPush({ ownerId: shop.id, kind: "vendor_product", title: "Your shop is approved", body: "Sign in and add your products.", data: { type: "SHOP_APPROVED" } })
    .catch((e) => console.warn("Shop approval notice note:", e.message));

// A shop hears what became of the products it sent for review
const decided = new Map(); // vendor id -> the listings decided since the last message
function noticeProductDecided(prisma, listing) {
  const { vendorId } = listing;
  decided.set(vendorId, (decided.get(vendorId) || new Set()).add(listing.id));
  onceQuiet(`decided:${vendorId}`, async () => {
    const ids = [...(decided.get(vendorId) || [])];
    decided.delete(vendorId);
    const found = await prisma.vendorProduct.findMany({ where: { id: { in: ids } }, select: { name: true, approvalStatus: true } });
    const tell = (type, title, body) => push.sendPartnerPush({ ownerId: vendorId, kind: "vendor_product", title, body, data: { type, tab: "products" } });
    const live = found.filter((l) => l.approvalStatus === "APPROVED");
    const back = found.filter((l) => l.approvalStatus === "REJECTED");
    if (live.length === 1) await tell("PRODUCT_LIVE", "Your product is live", `Customers can order ${live[0].name} now.`);
    if (live.length > 1) await tell("PRODUCT_LIVE", `${live.length} of your products are live`, "Customers can order them now.");
    if (back.length === 1) await tell("PRODUCT_BACK", "A product is not approved", `Change ${back[0].name} and save, and it is checked again.`);
    if (back.length > 1) await tell("PRODUCT_BACK", `${back.length} products are not approved`, "Change them and save, and they are checked again.");
  });
}

module.exports = { rupees, staffDevice, staffFor, tellStaff, noticeNewOrder, noticeNewShop, noticeShopApproved, noticeProductWaiting, noticeProductDecided };
