// What the assistant answers with: the format the AI service must keep to, and the check of what comes back.
// The browser turns it into the calculator's list, products and buttons. Quantities and prices are never taken from here.
const NUMBER = { type: "number" };
const oneOf = (...values) => ({ type: typeof values[0], enum: values });
const object = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

// The jobs of the calculator with their sizes (src/utils/materialEstimate.js, WORK_FIELDS)
const WORKS = {
  house: { area: NUMBER, floors: oneOf(1, 2, 3, 4) },
  slab: { length: NUMBER, width: NUMBER, thickness: oneOf(4, 5, 6) },
  wall: { length: NUMBER, height: NUMBER, thickness: oneOf(4.5, 9), openings: NUMBER },
  plaster: { place: oneOf("inside", "outside", "ceiling"), length: NUMBER, height: NUMBER, openings: NUMBER },
  floor: { length: NUMBER, width: NUMBER, thickness: oneOf(2, 3, 4) },
  paint: { place: oneOf("inside", "outside"), length: NUMBER, width: NUMBER, height: NUMBER, coats: oneOf(1, 2), openings: NUMBER },
};
const MATERIALS = ["cement", "tmt", "sand", "sand_coarse", "sand_fine", "gitti", "bricks", "paint", "paint_inside", "paint_outside", "other"];
const UNITS = ["bag", "kg", "quintal", "ton", "bar", "bundle", "CFT", "trolley", "dumper", "brick", "litre", "other"];
const SHOW = ["nothing", "orders", "contact"];

const LINE = {
  said: { type: "string" },
  material: { type: "string", enum: MATERIALS },
  product: { type: "string" },
  quantity: NUMBER,
  mm: NUMBER,
  unit: { type: "string", enum: UNITS },
};

// The facts come first, so the message is written with them in view
const ANSWER_SCHEMA = object({
  jobs: { type: "array", items: { anyOf: Object.entries(WORKS).map(([work, sizes]) => object({ work: oneOf(work), ...sizes, count: { type: "integer" } })) } },
  list: { type: "array", items: object(LINE) },
  products: { type: "array", items: { type: "string" } },
  show: { type: "string", enum: SHOW },
  reply: { type: "string" },
  next: { type: "array", items: { type: "string" } },
});

const MAX = { jobs: 4, count: 50, lines: 40, products: 4, next: 3, reply: 1500, said: 80, suggestion: 90, quantity: 1000000 };

const items = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);
// Without control characters; line breaks stay where they are meant to be read
const text = (value, max) => (typeof value === "string" ? value.replace(/[^\P{C}\n\u200c\u200d]/gu, "").trim().slice(0, max) : "");
const amount = (value, max = MAX.quantity) => (Number.isFinite(value) && value > 0 && value <= max ? Math.round(value * 100) / 100 : 0);

function readJob(job) {
  const sizes = Object.hasOwn(WORKS, job?.work) ? WORKS[job.work] : null;
  if (!sizes) return null;
  const read = { work: job.work };
  for (const [key, kind] of Object.entries(sizes)) {
    read[key] = kind.enum ? job[key] : amount(job[key]);
    if (kind.enum ? !kind.enum.includes(job[key]) : !read[key] && key !== "openings") return null;
  }
  return { ...read, count: Number.isInteger(job.count) ? Math.min(Math.max(job.count, 1), MAX.count) : 1 };
}

function readLine(line, productOf) {
  if (!line || !MATERIALS.includes(line.material)) return null;
  return {
    said: text(line.said, MAX.said).replace(/\s+/g, " "),
    material: line.material,
    product: productOf(line.product) || "",
    quantity: amount(line.quantity),
    mm: amount(line.mm, 150),
    unit: UNITS.includes(line.unit) ? line.unit : "other",
  };
}

/** The answer with everything unknown left out, or null when it isn't one. productOf(x): the product's id (or code), or null. */
function readAnswer(raw, productOf) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const answer = {
    jobs: items(raw.jobs, MAX.jobs).map(readJob).filter(Boolean),
    list: items(raw.list, MAX.lines).map((line) => readLine(line, productOf)).filter(Boolean),
    products: [...new Set(items(raw.products, MAX.products).map(productOf).filter(Boolean))],
    show: SHOW.includes(raw.show) ? raw.show : "nothing",
    reply: text(raw.reply, MAX.reply),
    next: [...new Set(items(raw.next, MAX.next).map((t) => text(t, MAX.suggestion).replace(/\s+/g, " ")).filter(Boolean))],
  };
  return answer.reply || answer.jobs.length > 0 || answer.list.length > 0 || answer.products.length > 0 ? answer : null;
}

module.exports = { ANSWER_SCHEMA, MATERIALS, UNITS, WORKS, readAnswer };
