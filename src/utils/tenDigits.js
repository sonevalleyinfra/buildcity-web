/**
 * The ten digits of an Indian mobile number as it is typed, pasted or filled in by the phone:
 * "+91 98765 43210", "0091 98765 43210" and "098765 43210" are all 9876543210. Digits after the tenth are dropped.
 */
export default function tenDigits(text) {
  let digits = String(text ?? "").replace(/\D/g, "");
  if (digits.length <= 10) return digits;
  digits = digits.replace(/^0+/, "");
  if (digits.startsWith("91")) {
    // With 91 typed by hand the number is complete at twelve. At eleven one digit is still to come: cutting it now would leave a wrong number.
    if (/^\s*(\+|00)/.test(text) || digits.length === 12 || /^910\d{10}$/.test(digits)) digits = digits.slice(2).replace(/^0/, "");
    else if (digits.length === 11) return digits;
  }
  return digits.slice(0, 10);
}
