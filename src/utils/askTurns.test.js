import test from "node:test";
import assert from "node:assert/strict";
import { answered, forgetTurns, saveTurns, savedTurns, turnsToSend } from "./askTurns.js";

const store = () => {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k), kept };
};
const ask = (text, more = {}) => ({ role: "user", text, ...more });
const say = (reply) => ({ role: "assistant", answer: { reply } });

test("kept without photos and without a question that has no answer", () => {
  const s = store();
  saveTurns([ask("a", { photo: true, preview: "data:image/jpeg;base64,/9j/" }), say("b"), ask("c")], s);
  assert.deepEqual(savedTurns(s), [ask("a", { photo: true }), say("b")]);
  forgetTurns(s);
  assert.equal(s.kept.size, 0);
  assert.deepEqual(savedTurns(s), []);
});

test("only the latest turns are kept, each answer with its question", () => {
  const s = store();
  const long = Array.from({ length: 41 }, (_, i) => (i % 2 ? say(String(i)) : ask(String(i))));
  saveTurns(long, s);
  const kept = savedTurns(s);
  assert.deepEqual([kept.length, kept[0], kept.at(-1)], [30, ask("10"), say("39")]);
});

test("something else in its place, or no storage at all, is no conversation", () => {
  const s = store();
  for (const bad of ["{}", "[1]", "nonsense", '[{"role":"assistant"}]', '[{"role":"user"}]']) {
    s.setItem("buildcity_ask", bad);
    assert.deepEqual(savedTurns(s), []);
  }
  assert.deepEqual(savedTurns(undefined), []);
  assert.doesNotThrow(() => saveTurns([ask("a"), say("b")], undefined));
});

test("the server gets the last twelve turns, a photo only as a note", () => {
  const long = Array.from({ length: 21 }, (_, i) => (i % 2 ? say(String(i)) : ask(String(i), { photo: true, preview: "x" })));
  const sent = turnsToSend(long);
  assert.equal(sent.length, 12);
  assert.deepEqual(sent.at(-1), { role: "user", text: "20", photo: true });
  assert.deepEqual(turnsToSend([ask("a")]), [{ role: "user", text: "a" }]);
  assert.deepEqual(answered([ask("a"), say("b"), ask("c")]), [ask("a"), say("b")]);
});
