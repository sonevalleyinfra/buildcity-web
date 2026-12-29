import { GRADES, SITE_QUESTIONS, constructionServices, serviceRates, varanasiServiceAreas } from "../data/servicesData.js";
import { checkAddress } from "./addressCheck.js";
import { nameError } from "./customerName.js";
import { indiaDay, dayText } from "./indiaDay.js";
import { rupees } from "./priceDisplay.js";

export const MAX_AREA = 100000;
export const ANOTHER_AREA = "other";
export const VISIT_TIMES = [
  { value: "10 am to 1 pm", label: "Morning", note: "10 am to 1 pm" },
  { value: "2 pm to 5 pm", label: "Afternoon", note: "2 pm to 5 pm" },
  { value: "5 pm to 8 pm", label: "Evening", note: "5 pm to 8 pm" },
];

export const findService = (id) => constructionServices.find((s) => s.id === id) || null;

/** Grades only change the price of work with material; design work has none */
export const hasGrades = (service, withMaterial) => withMaterial && service.id !== "architect";

/** choice: { service, withMaterial, grade (a GRADES id), area } → { rate, total } in rupees */
export function serviceEstimate({ service, withMaterial, grade, area }) {
  const times = hasGrades(service, withMaterial) ? GRADES.find((g) => g.id === grade)?.times || 1 : 1;
  const rate = Math.round((withMaterial ? service.withMaterialRate : service.withoutMaterialRate) * times);
  return { rate, total: Math.round(rate * (Number(area) || 0)) };
}

export function areaProblem(service, area) {
  if (!Number(area)) return "Enter the size of the work.";
  if (area < service.minArea) return `We take on this work from ${rupees(service.minArea)} sq ft.`;
  if (area > MAX_AREA) return `Up to ${rupees(MAX_AREA)} sq ft. Call us for more.`;
  return "";
}

/** The size in an address (?area=1200), or 0 when there is none that can be used */
export function areaFrom(text) {
  const area = Math.round(Number(text));
  return area > 0 && area <= MAX_AREA ? area : 0;
}

/** The way people say an amount here: "₹17.8 lakh", "₹1.24 crore", "₹18,000" */
export function lakhText(amount) {
  if (amount >= 9_995_000) return `₹${+(amount / 10_000_000).toFixed(2)} crore`;
  if (amount >= 100_000) return `₹${+(amount / 100_000).toFixed(1)} lakh`;
  return `₹${rupees(amount)}`;
}

/** The next seven days, from tomorrow: [{ value: "2026-12-29", label: "Tue", note: "29 Dec" }] */
export const visitDays = (now = Date.now()) =>
  Array.from({ length: 7 }, (_, i) => {
    const value = indiaDay(i + 1, now);
    const weekday = new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
    return { value, label: i === 0 ? "Tomorrow" : weekday, note: dayText(value).replace(/ \d{4}$/, "") };
  });

/** What is wrong with each field of the visit form, "" where it is fine */
export const visitProblems = ({ fullName, phone, line, place }) => ({
  fullName: nameError(fullName),
  phone: checkAddress({ phone: phone ?? "" }),
  line: checkAddress({ street: line ?? "" }),
  place: place ? "" : "Please choose the area of the site.",
});

/** "With material, Premium" */
export function wayText({ service, withMaterial, grade }) {
  const way = serviceRates(service).find((r) => (r.mode === "with_material") === withMaterial).label;
  return hasGrades(service, withMaterial) ? `${way}, ${GRADES.find((g) => g.id === grade)?.name}` : way;
}

/** "Lanka / BHU, Varanasi 221005" */
export function placeText(place) {
  const area = varanasiServiceAreas.find((a) => a.id === place);
  return area ? `${area.name}, Varanasi ${area.pincode}` : "Varanasi, another area";
}

/** "Tue, 29 Dec 2026, 10 am to 1 pm" */
export function visitText({ day, time }) {
  const weekday = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
  return `${weekday}, ${dayText(day)}, ${time}`;
}

/** The parts of a booking, as [label, text]: shown to the customer and sent to BuildCity. Parts that were left out are not in it. */
export function bookingRows(booking) {
  const { service: id, works, area, brands, visit } = booking;
  const service = findService(id);
  const choice = { ...booking, service };
  const { rate, total } = serviceEstimate(choice);
  return [
    ["Service", service.name],
    ["Work", works.join(", ")],
    ["Price", `${wayText(choice)}, ₹${rupees(rate)} / sq ft`],
    ["Brands", Object.entries(brands).map(([material, brand]) => `${material}: ${brand}`).join("; ")],
    ["Size", `${rupees(area)} sq ft`],
    ["Estimate", `₹${rupees(total)}`],
    ["Contact", `${visit.fullName} (+91 ${visit.phone})`],
    ["Address", visit.line],
    ["Area", placeText(visit.place)],
    ["Visit", visitText(visit)],
    ...SITE_QUESTIONS.map(({ id: key, label }) => [label, visit.site[key]]),
    ["Note", visit.note],
  ].filter(([, text]) => text);
}

/** The WhatsApp message with which a booking reaches BuildCity */
export const bookingMessage = (booking) =>
  [`*BuildCity service booking ${booking.reference}*`, ...bookingRows(booking).map(([label, text]) => `${label}: ${text}`)].join("\n");

export const newReference = () => `BC-VNS-${Math.floor(100000 + Math.random() * 900000)}`;
