// A customer who has only verified an OTP is saved as "Customer 1234" until they tell us their name.
// The website has the same rule in src/utils/customerName.js.

const PLACEHOLDER = /^((verified )?customer|user|guest)\s*\d*$/i;
const NAME_CHARS = /^[\p{L}\p{M}\s.'-]+$/u;

/** The name without extra spaces, or "" when it is missing or only a placeholder */
function realName(value) {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  return name.length >= 2 && !PLACEHOLDER.test(name) ? name : "";
}

/** What is wrong with a name typed by the customer, or "" */
function nameError(value) {
  const name = realName(value);
  if (!name) return "Please enter your full name.";
  if (name.length > 60) return "Please enter a shorter name.";
  if (!NAME_CHARS.test(name)) return "Please use only letters, spaces, dots, hyphens and apostrophes in your name.";
  return "";
}

/** What is wrong with an email address, or "". It is optional, so an empty one is fine. */
function emailError(value) {
  const email = String(value ?? "").trim();
  if (!email) return "";
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "Please check the email address.";
}

module.exports = { realName, nameError, emailError };
