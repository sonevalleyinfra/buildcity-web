// The form for a shop or a district rep: what is wrong with it, field by field. The server checks the same again.

export const phoneProblem = (phone) => (/^\d{10}$/.test(phone) ? "" : "Enter a 10-digit mobile number.");

export function passwordProblem(password, phone, isNew) {
  const typed = String(password || "").trim();
  if (!typed) return isNew ? "Choose a password of at least 8 characters." : "";
  if (typed.length < 8) return "At least 8 characters.";
  if (phone.length === 10 && typed.replace(/\D/g, "").includes(phone)) return "Don't use the mobile number as the password.";
  return "";
}

/** The fields of a form in the order of the page. kind: "shop" or "rep"; whoPicks: "admin" sets the district and commission. */
export const staffStart = (kind, person = {}) => ({
  ...(kind === "shop" ? { shopName: person.shopName || "", ownerName: person.ownerName || "" } : { name: person.name || "" }),
  phone: person.phone || "",
  regionId: person.regionId || "",
  password: "",
  commissionRate: String(person.commissionRate ?? 10),
});

/** { field: text }, "" where it is fine */
export function staffProblems(values, { kind, isNew, asksDistrict, asksCommission }) {
  const need = (name, text) => (String(values[name] || "").trim() ? "" : text);
  const rate = String(values.commissionRate).trim();
  return {
    ...(kind === "shop" ? { shopName: need("shopName", "Enter the shop's name."), ownerName: need("ownerName", "Enter the owner's name.") } : { name: need("name", "Enter the name.") }),
    phone: phoneProblem(values.phone),
    regionId: asksDistrict ? need("regionId", "Choose the district.") : "",
    password: passwordProblem(values.password, values.phone, isNew),
    commissionRate: !asksCommission || (rate !== "" && Number(rate) >= 0 && Number(rate) <= 100) ? "" : "Enter a number from 0 to 100.",
  };
}

/** The address a shop gave when it signed itself up; the server keeps it as "Self-Register: Lanka, Varanasi" */
export const signUpAddress = (shop) => /^Self-Register:\s*(.+)$/s.exec(shop.addedByDr || "")?.[1].trim() || "";

/** APPROVED, PENDING or SUSPENDED */
export const shopStatus = (shop) => String(shop.status || "APPROVED").toUpperCase();
