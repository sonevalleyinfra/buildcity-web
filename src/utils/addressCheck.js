import { nameError } from "./customerName.js";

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

/** What is wrong with each field of the address form: { fullName, phone, line, pincode }, "" where it is fine */
export function addressProblems({ fullName, phone, line, pincode }) {
  return {
    fullName: nameError(fullName),
    phone: checkAddress({ phone: phone ?? "" }),
    line: checkAddress({ street: line ?? "" }),
    pincode: checkAddress({ pincode: pincode ?? "" }),
  };
}
