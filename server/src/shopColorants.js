// What a shop asks for a mixed colour: one set of rates for all its paints (docs/rules.md 8.5), kept with the shop.
const { Prisma } = require("@prisma/client");
const { checkColorantRates } = require("./colorantRates");
const { ensureColumn } = require("./ensureColumn");

const ensureColorantColumn = (prisma, opts) => ensureColumn(prisma, { table: "vendors", column: "colorant_rates", type: "JSONB" }, opts);

// typed: { light, medium, dark }, all empty for a shop that mixes no colours. Returns { value } as saved, or { error, field }.
async function saveColorantRates(prisma, vendorId, typed) {
  const checked = checkColorantRates(typed);
  if (checked.error) return checked;
  await prisma.vendor.update({ where: { id: vendorId }, data: { colorantRates: checked.value || Prisma.DbNull } });
  return checked;
}

module.exports = { ensureColorantColumn, saveColorantRates };
