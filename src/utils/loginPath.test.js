import test from "node:test";
import assert from "node:assert/strict";
import { loginPathAt, loginPathFor } from "./loginPath.js";

test("logging out leads to the sign-in page of that role", () => {
  assert.equal(loginPathFor({ role: "admin" }), "/admin/login");
  assert.equal(loginPathFor({ role: "ADMIN" }), "/admin/login");
  assert.equal(loginPathFor({ role: "vendor" }), "/vendor/login");
  assert.equal(loginPathFor({ role: "dr" }), "/vendor/login");
  assert.equal(loginPathFor({ role: "customer", vendorInfo: { id: "v1" } }), "/vendor/login");
  assert.equal(loginPathFor({ role: "customer", vendorInfo: null, drInfo: null }), "/login");
  assert.equal(loginPathFor(null), "/login");
});

test("an ended session leads to the sign-in page of that part of the website", () => {
  assert.equal(loginPathAt("/admin/dashboard"), "/admin/login");
  assert.equal(loginPathAt("/dr/dashboard"), "/vendor/login");
  assert.equal(loginPathAt("/vendor/dashboard"), "/vendor/login");
  assert.equal(loginPathAt("/drums"), "/login");
  assert.equal(loginPathAt("/orders"), "/login");
});
