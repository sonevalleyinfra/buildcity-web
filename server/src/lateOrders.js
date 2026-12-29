// An order that nobody accepts rings again: on the shop's phones after 10 minutes, and 20 minutes later on those of the
// district's reps and the admin, whose screens call it late from then on too (WAITING_MINUTES, src/utils/orderActions.js).
// Only while BuildCity delivers, 8 am to 8 pm India time: what came in at night rings in the morning.
const { orderCode, orderLabel } = require("./orderNumber");
const push = require("./pushService");
const { rupees, tellStaff } = require("./staffNotices");

const MINUTE = 60 * 1000;
const SHOP_AFTER = 10 * MINUTE;
const STAFF_AFTER = 20 * MINUTE;
const TOO_OLD = 24 * 60 * MINUTE;
const isDay = (now) => {
  const hour = new Date(now.getTime() + 5.5 * 60 * MINUTE).getUTCHours();
  return hour >= 8 && hour < 20;
};

// Who was reminded of which order ("shop" or "staff"): each hears it once, also while two copies of the server run.
// Made here because production does not run `prisma db push`. Orders don't depend on it, so the server starts without it.
const CREATE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS public.order_reminders (
  order_id TEXT NOT NULL,
  who TEXT NOT NULL,
  sent_at TIMESTAMP(3) NOT NULL,
  CONSTRAINT order_reminders_pkey PRIMARY KEY (order_id, who)
)`;
let hasTable = false;
async function ensureTable(prisma) {
  if (hasTable) return;
  const [{ found }] = await prisma.$queryRawUnsafe("SELECT to_regclass('public.order_reminders') IS NOT NULL AS found");
  if (!found) await prisma.$executeRawUnsafe(CREATE_TABLE_SQL);
  hasTable = true;
}

const tellShop = (shop, orders) => {
  const [first] = orders;
  const one = orders.length === 1;
  return push.sendPartnerPush({
    ownerId: shop.id, phone: shop.phone, kind: "vendor_order",
    title: one ? "An order is still waiting" : `${orders.length} orders are still waiting`,
    body: one ? `${orderLabel(first)}, ${rupees(first.totalAmount)}. Open the app and accept it.` : "Open the app and accept them.",
    data: { type: "ORDER_WAITING", tab: "orders", ...(one && { orderId: first.id, orderNumber: orderCode(first) }) },
  }).catch((e) => console.warn("Late order push note:", e.message));
};

const tellReps = (prisma, shop, orders) =>
  tellStaff(prisma, shop.regionId, {
    type: "STAFF_ORDER_WAITING", tab: "orders", title: `${shop.shopName} hasn't answered`,
    body: `${orders.length === 1 ? `${orderLabel(orders[0])}, ${rupees(orders[0].totalAmount)}, is` : `${orders.length} orders are`} still waiting. Call the shop.`,
  });

async function remindOfLateOrders(prisma, now = new Date()) {
  if (!isDay(now)) return;
  await ensureTable(prisma);
  const ago = (ms) => new Date(now.getTime() - ms);
  const late = await prisma.order.findMany({
    where: { status: "PENDING", createdAt: { gt: ago(TOO_OLD), lte: ago(SHOP_AFTER) } },
    select: { id: true, orderNumber: true, totalAmount: true, items: { take: 1, select: { vendor: { select: { id: true, phone: true, shopName: true, regionId: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  if (late.length === 0) return;
  const told = new Map((await prisma.orderReminder.findMany({ where: { orderId: { in: late.map((o) => o.id) } } })).map((r) => [`${r.who}:${r.orderId}`, r.sentAt]));

  // The rows come first and the messages after them; an order whose row the other copy of the server wrote is left to it.
  // One message for all late orders of a shop.
  const remind = async (who, orders, tell) => {
    if (orders.length === 0) return;
    const written = await prisma.orderReminder.createManyAndReturn({ data: orders.map((o) => ({ orderId: o.id, who, sentAt: now })), skipDuplicates: true });
    const mine = orders.filter((o) => o.items[0]?.vendor && written.some((r) => r.orderId === o.id));
    for (const shop of new Map(mine.map((o) => [o.items[0].vendor.id, o.items[0].vendor])).values()) {
      await tell(shop, mine.filter((o) => o.items[0].vendor.id === shop.id));
    }
  };
  await remind("shop", late.filter((o) => !told.has(`shop:${o.id}`)), tellShop);
  await remind("staff", late.filter((o) => told.get(`shop:${o.id}`) <= ago(STAFF_AFTER) && !told.has(`staff:${o.id}`)), (shop, orders) => tellReps(prisma, shop, orders));
}

// Looks once a minute. What goes wrong is logged once and tried again.
function startLateOrderReminders(prisma, { shouldStop }) {
  let lastNote = "";
  setInterval(async () => {
    if (shouldStop()) return;
    const note = await remindOfLateOrders(prisma).then(() => "", (e) => String(e.message).replace(/\s+/g, " ").trim());
    if (note && note !== lastNote) console.warn("Late order reminder note:", note);
    lastNote = note;
  }, MINUTE).unref();
}

module.exports = { remindOfLateOrders, startLateOrderReminders };
