import { WORKS } from "../../data/works";
import { feetText } from "../../utils/feet";
import { WORK_FIELDS } from "../../utils/materialEstimate";

/** "Roof slab, 20 ft x 15 ft, 5 in" */
export function jobInWords(work, values) {
  const { name } = WORKS.find((w) => w.key === work);
  if (work === "house") return `${name}, ${Number(values.area).toLocaleString("en-IN")} sq ft, ${values.floors === 1 ? "1 floor" : `${values.floors} floors`}`;
  const sides = ["length", "width", "height"].filter((k) => values[k]).map((k) => feetText(values[k])).join(" x ");
  return [name, values.place, sides, values.thickness && `${values.thickness} in`].filter(Boolean).join(", ");
}

/** The calculator with this job filled in */
export const jobPath = (work, values) =>
  `/calculator?${new URLSearchParams({ work, ...Object.fromEntries(WORK_FIELDS[work].filter((f) => values[f.key] !== undefined).map((f) => [f.key, String(values[f.key])])) })}`;
