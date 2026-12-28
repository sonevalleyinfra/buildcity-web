import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { nameError, realName } from "./customerName.js";

const server = createRequire(import.meta.url)("../../server/src/customerName.js");
const names = [null, undefined, "", " ", "A", "Customer", "customer 1234", "Customer1234", "Verified Customer", "User 12", 42, "Customer Singh", "Ramesh Kumar", "  Ramesh   Kumar ", "मोहम्मद इरफ़ान", "A. D'Souza-Rao", "<b>Ram</b>", "R".repeat(61)];

test("placeholder names are not names", () => {
  for (const name of names.slice(0, 11)) assert.equal(realName(name), "", String(name));
  assert.equal(realName("Customer Singh"), "Customer Singh");
  assert.equal(realName("  Ramesh   Kumar "), "Ramesh Kumar");
});

test("the website and the server judge every name the same way", () => {
  for (const name of names) {
    assert.equal(realName(name), server.realName(name), String(name));
    assert.equal(nameError(name), server.nameError(name), String(name));
  }
});
