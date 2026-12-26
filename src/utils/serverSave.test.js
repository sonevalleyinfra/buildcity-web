import test from "node:test";
import assert from "node:assert/strict";
import { createSave } from "./serverSave.js";

const answer = (status, body) => async () => new Response(body === undefined ? "" : JSON.stringify(body), { status });

test("a save resolves with what the server saved, and sends the body as JSON", async () => {
  const calls = [];
  const save = createSave((path, options) => { calls.push([path, options]); return answer(200, { id: "1", price: 0 })(); });
  assert.deepEqual(await save("PATCH", "/x", { price: 0 }), { id: "1", price: 0 });
  assert.deepEqual(calls, [["/x", { method: "PATCH", body: '{"price":0}' }]]);
  await save("DELETE", "/x");
  assert.deepEqual(calls[1], ["/x", { method: "DELETE" }]);
});

test("a refused save throws the server's own words and code", async () => {
  await assert.rejects(createSave(answer(409, { error: "Already exists.", code: "IN_USE" }))("POST", "/x", {}), { message: "Already exists.", code: "IN_USE", status: 409 });
  await assert.rejects(createSave(answer(502))("POST", "/x", {}), { message: "Please try again. (Error 502)" });
});

test("no connection is a failed save, never a saved one", async () => {
  await assert.rejects(createSave(async () => { throw new TypeError("Failed to fetch"); })("POST", "/x", {}), { message: "We couldn't reach the server. Check your internet and try again." });
});
