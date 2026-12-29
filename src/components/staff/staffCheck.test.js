import test from "node:test";
import assert from "node:assert/strict";
import { signUpAddress, staffProblems, staffStart } from "./staffCheck.js";

// Made-up values, only for these checks
const SAMPLE_PHONE = "9876543210";
const SAMPLE_CODE = "Kashi-Shop#2027";
const good = { ...staffStart("shop"), shopName: "Kashi Hardware", ownerName: "Ramesh", phone: SAMPLE_PHONE, password: SAMPLE_CODE };
const wrong = (values, how) => Object.entries(staffProblems({ ...good, ...values }, { kind: "shop", isNew: true, ...how })).filter(([, text]) => text);

test("a complete form has no problems", () => {
  assert.deepEqual(wrong({}), []);
  assert.deepEqual(wrong({ regionId: "r1" }, { asksDistrict: true, asksCommission: true }), []);
});

test("each empty field says what to enter, in the order of the page", () => {
  assert.deepEqual(wrong({ shopName: " ", ownerName: "", phone: "98765", password: "" }, { asksDistrict: true }), [
    ["shopName", "Enter the shop's name."],
    ["ownerName", "Enter the owner's name."],
    ["phone", "Enter a 10-digit mobile number."],
    ["regionId", "Choose the district."],
    ["password", "Choose a password of at least 8 characters."],
  ]);
});

test("an edit keeps the present password when none is typed", () => {
  assert.deepEqual(wrong({ password: "" }, { isNew: false }), []);
  assert.deepEqual(wrong({ password: "short" }, { isNew: false }), [["password", "At least 8 characters."]]);
});

test("the mobile number is no password", () => {
  assert.deepEqual(wrong({ password: SAMPLE_PHONE }), [["password", "Don't use the mobile number as the password."]]);
  assert.deepEqual(wrong({ password: "shop 98765 43210" }), [["password", "Don't use the mobile number as the password."]]);
});

test("commission from 0 to 100, for the admin only", () => {
  assert.deepEqual(wrong({ commissionRate: "" }), []);
  for (const commissionRate of ["", "-1", "101", "x"]) assert.equal(wrong({ commissionRate }, { asksCommission: true }).length, 1, commissionRate);
  assert.deepEqual(wrong({ commissionRate: "0" }, { asksCommission: true }), []);
});

test("a rep has one name; a saved person fills the form", () => {
  assert.deepEqual(Object.keys(staffProblems(staffStart("rep"), { kind: "rep", isNew: true })), ["name", "phone", "regionId", "password", "commissionRate"]);
  assert.deepEqual(staffStart("shop", { shopName: "A", ownerName: "B", phone: "9876543210", regionId: "r1", commissionRate: 0, password: "x" }), { shopName: "A", ownerName: "B", phone: "9876543210", regionId: "r1", password: "", commissionRate: "0" });
});

test("the address from a shop's own sign-up; none when the team added the shop", () => {
  assert.equal(signUpAddress({ addedByDr: "Self-Register: Near Shiv Mandir,\nLanka " }), "Near Shiv Mandir,\nLanka");
  for (const addedByDr of ["Self-Register", "Super Admin", "Ravi (Varanasi)", "", null, undefined]) assert.equal(signUpAddress({ addedByDr }), "", String(addedByDr));
});
