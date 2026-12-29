import test from "node:test";
import assert from "node:assert/strict";
import { newPasswordProblems, signInProblems, signUpProblems } from "./partnerCheck.js";

// Made-up values, only for these checks
const SAMPLE_PHONE = "9876543210";
const SAMPLE_CODE = "Kashi-Shop#2027";
const shop = { shopName: "Kashi Hardware", ownerName: "Ramesh", phone: SAMPLE_PHONE, otp: "123456", password: SAMPLE_CODE };
const wrong = (problems) => Object.entries(problems).filter(([, text]) => text);

test("signing in needs the number and the password", () => {
  assert.deepEqual(wrong(signInProblems({ phone: SAMPLE_PHONE, password: "x" })), []);
  assert.deepEqual(wrong(signInProblems({ phone: "98765", password: " " })), [["phone", "Enter a 10-digit mobile number."], ["password", "Enter your password."]]);
});

test("an empty sign-up form says what to enter, in the order of the page", () => {
  assert.deepEqual(wrong(signUpProblems({ shopName: "", ownerName: " ", phone: "", otp: "", password: "" }, false)), [
    ["shopName", "Enter the shop's name."],
    ["ownerName", "Enter the owner's name."],
    ["phone", "Enter a 10-digit mobile number."],
    ["password", "Choose a password of at least 8 characters."],
  ]);
});

test("a good number still has to be confirmed: first Send OTP, then the OTP", () => {
  assert.deepEqual(wrong(signUpProblems(shop, false)), [["sendOtp", "Tap Send OTP to confirm this number."]]);
  assert.deepEqual(wrong(signUpProblems({ ...shop, otp: "12345" }, true)), [["otp", "Enter the 6-digit OTP."]]);
  assert.deepEqual(wrong(signUpProblems(shop, true)), []);
});

test("a new password asks for the same proof", () => {
  assert.deepEqual(wrong(newPasswordProblems({ phone: SAMPLE_PHONE, otp: "", password: "short" }, false)), [["sendOtp", "Tap Send OTP to confirm this number."], ["password", "At least 8 characters."]]);
  assert.deepEqual(wrong(newPasswordProblems({ phone: SAMPLE_PHONE, otp: "123456", password: SAMPLE_PHONE }, true)), [["password", "Don't use the mobile number as the password."]]);
  assert.deepEqual(wrong(newPasswordProblems(shop, true)), []);
});
