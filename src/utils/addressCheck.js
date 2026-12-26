// The same rule as addressError in server/src/orderAddress.js: details a driver can use.
// Returns the text to show, or "". A field that is left out is not checked.
export function checkAddress({ phone, street, pincode }) {
  if (phone !== undefined) {
    const digits = String(phone ?? "").replace(/\D/g, "");
    const ok = digits.length === 10 || (digits.length === 11 && digits.startsWith("0")) || (digits.length === 12 && digits.startsWith("91"));
    if (!ok) return "Please enter a 10-digit mobile number.";
  }
  if (street !== undefined && String(street ?? "").trim().length < 5) {
    return "Please enter the full address: house or plot number, street and area.";
  }
  if (pincode !== undefined && !/^\d{6}$/.test(String(pincode ?? "").trim())) return "Please enter a 6-digit pincode.";
  return "";
}
