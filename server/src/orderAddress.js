// An order points at a row in "addresses". That row must keep saying what it said when the order was placed,
// so an address used by an order is never rewritten or removed; archived rows are hidden from the customer's list.

const { isValidPhoneInput } = require("./otp");

// Same boot contract as ensureOrderItemSchema: prod does not run `prisma db push`, so the column self-provisions here;
// throws after bounded retries so the caller refuses to boot and the platform keeps the old container.
const ADDRESS_SCHEMA_DELAYS_MS = [1000, 2000, 4000, 8000];

const HAS_COLUMN_SQL =
  "SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('addresses') AND attname = 'archived_at' AND NOT attisdropped";

// Nullable without a default: no table rewrite, so the lock is held only for a moment
const ADD_COLUMN_SQL = "ALTER TABLE addresses ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP(3)";

const oneLine = (e) => String((e && e.message) || e).replace(/\s+/g, " ").trim();

async function ensureAddressSchema(prisma, opts = {}) {
  const delaysMs = opts.delaysMs || ADDRESS_SCHEMA_DELAYS_MS;
  const sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const log = opts.log || console;
  const shouldStop = opts.shouldStop || (() => false);
  const max = delaysMs.length + 1;
  let lastError = null;
  for (let i = 1; i <= max; i++) {
    if (shouldStop()) return;
    try {
      const cols = await prisma.$queryRawUnsafe(HAS_COLUMN_SQL);
      if (Array.isArray(cols) && cols.length > 0) return;
      await prisma.$transaction([
        prisma.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'"),
        prisma.$executeRawUnsafe(ADD_COLUMN_SQL),
      ]);
      log.log("[addresses] ensured addresses.archived_at");
      return;
    } catch (e) {
      lastError = e;
      log.error(`[addresses] ensure schema attempt ${i}/${max} failed: ${(e && e.code) || ""} ${oneLine(e)}`);
      if (i < max) {
        if (shouldStop()) return;
        await sleep(delaysMs[i - 1]);
      }
    }
  }
  throw new Error(`addresses.archived_at is missing and could not be added after ${max} attempts: ${oneLine(lastError)}`, { cause: lastError });
}

// What the shop reads on an order
const DELIVERY_FIELDS = ["fullName", "phone", "street", "city", "state", "pincode"];
const MAX_LETTERS = { fullName: 80, street: 300, city: 60, state: 60 };

// A new or changed phone, street or pincode must be one a driver can use. A value that is already saved is left alone,
// so an old address can still be made the default or have its name corrected. Returns the text for the customer, or "".
// Sandbox customer numbers start with 1, so any 10 digits count, with or without 0 or +91 in front.
function addressError(data, saved = {}) {
  const isNew = (field) => data[field] !== undefined && data[field] !== saved[field];
  if (Object.entries(MAX_LETTERS).some(([field, most]) => isNew(field) && String(data[field] ?? "").length > most)) {
    return "Please write a shorter name and address.";
  }
  if (isNew("phone") && !isValidPhoneInput(data.phone)) return "Please enter a 10-digit mobile number.";
  if (isNew("street") && String(data.street ?? "").trim().length < 5) {
    return "Please enter the full address: house or plot number, street and area.";
  }
  if (isNew("pincode") && !/^\d{6}$/.test(String(data.pincode ?? "").trim())) return "Please enter a 6-digit pincode.";
  return "";
}

// Locks the customer's address rows (always in the same order) and reads the one asked for.
// A checkout using this address waits until the change is finished.
async function lockAddress(tx, { id, userId }) {
  await tx.$queryRaw`SELECT id FROM addresses WHERE "userId" = ${userId} ORDER BY id FOR UPDATE`;
  return tx.address.findFirst({ where: { id, archivedAt: null } });
}

// Edits a saved address. It keeps its id; orders already placed move to an archived copy of the old details.
// Returns null when the address is no longer there.
async function editAddress(prisma, address, data) {
  return prisma.$transaction(async (tx) => {
    const row = await lockAddress(tx, address);
    if (!row) return null;
    const changed = DELIVERY_FIELDS.some((field) => data[field] !== undefined && data[field] !== row[field]);
    if (changed && (await tx.order.count({ where: { addressId: row.id } })) > 0) {
      const { id: _id, ...details } = row;
      const copy = await tx.address.create({ data: { ...details, isDefault: false, archivedAt: new Date() } });
      await tx.$executeRaw`UPDATE "orders" SET "addressId" = ${copy.id} WHERE "addressId" = ${row.id}`;
    }
    if (data.isDefault) {
      await tx.address.updateMany({ where: { userId: row.userId, id: { not: row.id } }, data: { isDefault: false } });
    }
    return tx.address.update({ where: { id: row.id }, data, include: { region: true } });
  }, { maxWait: 10000, timeout: 15000 });
}

// Removes a saved address from the customer's list. The row stays when an order was placed with it.
async function removeAddress(prisma, address) {
  return prisma.$transaction(async (tx) => {
    const row = await lockAddress(tx, address);
    if (!row) return;
    // The list shows the same place saved twice as one address, so its copies go too
    const place = (a) => [a.street, a.city, a.pincode].map((v) => String(v || "").toLowerCase().trim()).join("_");
    const saved = await tx.address.findMany({ where: { userId: row.userId, archivedAt: null } });
    for (const { id } of saved.filter((a) => place(a) === place(row))) {
      if ((await tx.order.count({ where: { addressId: id } })) > 0) {
        await tx.address.update({ where: { id }, data: { archivedAt: new Date(), isDefault: false } });
      } else {
        await tx.address.delete({ where: { id } });
      }
    }
  }, { maxWait: 10000, timeout: 15000 });
}

module.exports = { ensureAddressSchema, addressError, editAddress, removeAddress };
