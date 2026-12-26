import test from "node:test";
import assert from "node:assert/strict";
import { createRequestIds } from "./requestId.js";

test("the same change keeps its id until it is answered", () => {
  const ids = createRequestIds();
  const first = ids.idFor("POST", "/returns", "{1}");
  assert.match(first, /^[\w-]{16,64}$/);
  assert.equal(ids.idFor("POST", "/returns", "{1}"), first);
  assert.notEqual(ids.idFor("POST", "/returns", "{2}"), first);
  ids.answered("POST", "/returns", "{1}");
  assert.notEqual(ids.idFor("POST", "/returns", "{1}"), first);
});
