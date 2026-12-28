import { realName } from "./customerName.js";

/** The address in the customer's profile: it has no row of its own to change */
export const PROFILE_ADDRESS_ID = "addr_profile";

const cityIn = (text) => (/mirzapur/i.test(text) ? "Mirzapur" : /varanasi/i.test(text) ? "Varanasi" : null);

const plain = (text) => String(text || "").toLowerCase().trim();

/** Is the address in this district? By the whole name: "Varanasi" is not "Varanasi Rural". */
export function deliversTo(address, district) {
  const wanted = plain(district || "Varanasi");
  return Boolean(address) && [...String(address.city || "").split(","), address.districtName, address.regionName].some((name) => plain(name) === wanted);
}

/**
 * The saved addresses as checkout lists them: [{ id, fullName, phone, street, city, state, pincode }].
 * Every address with a street is kept. An old one without a city gets it from its text, else the chosen district.
 */
export function checkoutAddresses(saved, user, district) {
  const list = (saved || [])
    .map((a) => ({
      id: a.id,
      fullName: realName(a.fullName) || realName(user?.name) || a.fullName || "Customer",
      phone: a.phone || user?.phone || "",
      street: String(a.line || a.street || "").trim(),
      city: a.city || a.districtName || cityIn(a.line || a.street || "") || district,
      state: a.state || "Uttar Pradesh",
      pincode: a.pincode || "221001",
    }))
    .filter((a) => a.street)
    .map((a) => ({ ...a, id: a.id || a.street }));
  const ofProfile = String(user?.address || "").trim();
  if (ofProfile) {
    list.unshift({
      id: PROFILE_ADDRESS_ID, fullName: user.name || "Customer", phone: user.phone || "", street: ofProfile,
      city: user.city || cityIn(ofProfile) || district, state: "Uttar Pradesh", pincode: "221001",
    });
  }
  return [...new Map(list.map((a) => [a.id, a])).values()];
}
