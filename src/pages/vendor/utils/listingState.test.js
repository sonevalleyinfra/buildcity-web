import assert from "node:assert/strict";
import test from "node:test";
import { isDisabled, listingStatus, liveFirst } from "./listingState.js";

const p = (id, approvalStatus, isActive) => ({ id, approvalStatus, isActive });

test("live first, then in review or rejected, then disabled, each in the order they came", () => {
  const list = [p("off1", "APPROVED", false), p("review", "PENDING_REVIEW", false), p("live1", "APPROVED", true), p("off2", "APPROVED", false), p("rejected", "REJECTED", false), p("live2", "APPROVED", true)];
  assert.deepEqual(liveFirst(list).map((x) => x.id), ["live1", "live2", "review", "rejected", "off1", "off2"]);
  assert.equal(list[0].id, "off1");
});

test("a product in review is not called disabled", () => {
  assert.equal(isDisabled(p("a", "PENDING_REVIEW", false)), false);
  assert.equal(listingStatus(p("a", "PENDING_REVIEW", false)), "PENDING_REVIEW");
  assert.equal(listingStatus(p("a", "APPROVED", false)), "DISABLED");
  assert.equal(listingStatus(p("a", "APPROVED", true)), "APPROVED");
});
