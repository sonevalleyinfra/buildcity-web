import { passwordProblem, phoneProblem } from "../staff/staffCheck.js";

// The three forms on the partner sign-in page: { field: text }, "" where it is fine, in the order of the page.
// The server checks the same again.

const need = (value, text) => (String(value || "").trim() ? "" : text);

/** isSent: an OTP went to the number that is in the form now. "sendOtp" is the button beside the number. */
const confirmedPhone = ({ phone, otp }, isSent) => {
  const wrong = phoneProblem(phone);
  return {
    phone: wrong,
    sendOtp: wrong || isSent ? "" : "Tap Send OTP to confirm this number.",
    otp: !isSent || /^\d{6}$/.test(otp) ? "" : "Enter the 6-digit OTP.",
  };
};

export const signInProblems = ({ phone, password }) => ({ phone: phoneProblem(phone), password: need(password, "Enter your password.") });

export const signUpProblems = (values, isSent) => ({
  shopName: need(values.shopName, "Enter the shop's name."),
  ownerName: need(values.ownerName, "Enter the owner's name."),
  ...confirmedPhone(values, isSent),
  password: passwordProblem(values.password, values.phone, true),
});

export const newPasswordProblems = (values, isSent) => ({ ...confirmedPhone(values, isSent), password: passwordProblem(values.password, values.phone, true) });
