// What a shop needs to deliver: a number it can call, a street it can find and a full pincode.
// Returns the message to show, or "" when the address is usable.
export function checkAddress({ phone, street, pincode }) {
  if (!/^(?:\+?91)?\d{10}$/.test(String(phone || "").replace(/[\s-]/g, ""))) return "Please enter a 10-digit mobile number, so the shop can call you.";
  if (String(street || "").trim().length < 5) return "Please enter the full site address: house or plot number, street and a landmark.";
  if (!/^\d{6}$/.test(String(pincode || "").trim())) return "Please enter a 6-digit pincode.";
  return "";
}
