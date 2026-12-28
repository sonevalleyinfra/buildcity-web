// The order number people see and read out: 261228-4827 = the order date in India time, four digits.
// The digits come from a database counter, mixed up so they don't show how many orders there are. Any 10,000 orders
// in a row get different digits, so a number can't repeat within a day. src/utils/formatId.js shows the same number.
const ORDER_NUMBER = /^\d{6}-\d{4}$/;
const IST_MS = 5.5 * 60 * 60 * 1000;

// Two-digit halves swapped and shifted a few times: every counter value from 0 to 9999 gives its own four digits
function mixDigits(counter) {
  const n = Number(BigInt(counter) % 10000n);
  let left = Math.floor(n / 100);
  let right = n % 100;
  for (const [times, plus] of [[37, 41], [73, 19], [59, 67], [83, 7]]) {
    [left, right] = [right, (left + ((right * right * times + right * 7 + plus) % 101)) % 100];
  }
  return String(left * 100 + right).padStart(4, "0");
}

const makeOrderNumber = (counter, date = new Date()) =>
  `${new Date(new Date(date).getTime() + IST_MS).toISOString().slice(2, 10).replace(/-/g, "")}-${mixDigits(counter)}`;

async function nextOrderNumbers(db, dates) {
  const rows = await db.$queryRaw`SELECT nextval('order_number_seq') AS n FROM generate_series(1, ${dates.length}::int)`;
  return dates.map((date, i) => makeOrderNumber(rows[i].n, date));
}

// For messages. An order without a proper number yet (placed while a new version starts) keeps the older short code.
const orderCode = (order) =>
  ORDER_NUMBER.test(order?.orderNumber || "") ? order.orderNumber : `ORD-*${String(order?.id || "").replace(/-/g, "").slice(-4).toUpperCase() || "0000"}`;
const orderLabel = (order) => `#${orderCode(order)}`;

const oneLine = (e) => String((e && e.message) || e).replace(/\s+/g, " ").trim();

// Same boot contract as ensureOrderItemSchema: prod does not run `prisma db push`, so the counter self-provisions here;
// throws after bounded retries so the caller refuses to boot and the platform keeps the old container.
async function ensureOrderNumbers(prisma, opts = {}) {
  const delaysMs = opts.delaysMs || [1000, 2000, 4000, 8000];
  const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const log = opts.log || console;
  const shouldStop = opts.shouldStop || (() => false);
  for (let i = 0; ; i++) {
    if (shouldStop()) return;
    try {
      const found = await prisma.$queryRawUnsafe("SELECT to_regclass('order_number_seq')::text AS name");
      if (!found[0]?.name) await prisma.$executeRawUnsafe("CREATE SEQUENCE IF NOT EXISTS order_number_seq");
      break;
    } catch (e) {
      log.error(`[orders] order number counter attempt ${i + 1}/${delaysMs.length + 1} failed: ${oneLine(e)}`);
      if (i >= delaysMs.length) throw new Error(`the order number counter could not be created: ${oneLine(e)}`, { cause: e });
      if (shouldStop()) return;
      await sleep(delaysMs[i]);
    }
  }
  // Older orders get a number from their own date. Screens cope without it, so a failure here never stops the server.
  try {
    let done = 0;
    while (!shouldStop()) {
      const rows = await prisma.$queryRaw`SELECT id, "createdAt" FROM orders WHERE "orderNumber" !~ '^[0-9]{6}-[0-9]{4}$' ORDER BY "createdAt", id LIMIT 500`;
      if (rows.length === 0) break;
      const numbers = await nextOrderNumbers(prisma, rows.map((r) => r.createdAt));
      await prisma.$executeRaw`UPDATE orders o SET "orderNumber" = v.number FROM unnest(${rows.map((r) => r.id)}::text[], ${numbers}::text[]) AS v(id, number) WHERE o.id = v.id AND o."orderNumber" !~ '^[0-9]{6}-[0-9]{4}$'`;
      done += rows.length;
    }
    if (done > 0) log.log(`[orders] gave ${done} older orders an order number`);
  } catch (e) {
    log.error(`[orders] older orders keep their old number for now: ${oneLine(e)}`);
  }
}

module.exports = { ORDER_NUMBER, mixDigits, makeOrderNumber, nextOrderNumbers, orderCode, orderLabel, ensureOrderNumbers };
