import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as web from "./paintPricing.js";
import { makePaintCartItem, tinChoices, tinsLeft, usesTinPicker } from "./paintCart.js";
import { withLivePrice } from "./tmtCart.js";
import { checkPaintDraft, paintDraftForListing, paintDraftForMaster, setAllDiscounts, setTinMrp, setTinPrice, sharedDiscount } from "../components/paint/paintDraft.js";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
// From the first comment after the header, without the way each side exports
const body = (src) => src.slice(src.indexOf("// A tin holding")).replace(/^export /gm, "").replace(/\nmodule\.exports = [\s\S]*$/, "").trim();

test("web and server copies are identical", () => {
  assert.equal(body(read("./paintPricing.js")), body(read("../../server/src/paintPricing.js")));
});

const master = { name: "Style", unit: "1 Litre Can", suggestedPrice: 244, customPacks: { availablePackSizes: ["4 Litre", "10 Litre", "20 Litre Bucket"] } };

test("tin sizes are read from the pack names and the unit", () => {
  assert.deepEqual(["1 Litre", "20 Litre Bucket", "500 ml", "1L Can", "0.5 ltr", "50 kg", "Bag", null].map(web.parseTinMl), [1000, 20000, 500, 1000, 500, null, null, null]);
  assert.deepEqual(web.offeredTins(master), [1000, 4000, 10000, 20000]);
  assert.deepEqual(web.offeredTins({ unit: "1 Litre", customPacks: null }), [], "a liquid without pack sizes is not a paint with tins");
  assert.equal(web.tinLabel(500), "500 ml");
  assert.equal(web.tinName("Style", 4000), "Style (4L)");
});

test("prices are checked per tin", () => {
  const check = (sizes) => web.validatePaintRates({ sizes }, [1000, 4000]);
  const one = { ml: 1000, price: 220, mrp: 244 };
  assert.deepEqual(check([{ ml: 4000, price: 860, mrp: 940 }, one]).value.sizes.map((s) => s.ml), [1000, 4000]);
  assert.match(check([]).error, /at least one/);
  assert.match(check([{ ...one, ml: 10000 }]).error, /doesn't come/);
  assert.match(check([one, one]).error, /twice/);
  assert.match(check([{ ...one, price: 250 }]).error, /can't be more than the MRP/);
  assert.match(check([{ ...one, price: "" }]).error, /Enter your price for the 1 L/);
  assert.match(check([{ ...one, active: false }]).error, /Tick at least one/);
});

test("stock is counted in litres and always comes back in full", () => {
  assert.equal(web.tinLitres(4000, 3), 12);
  assert.equal(web.tinLitres(500, 3), 2);
  assert.equal(web.maxTins(20000, 39), 1);
  // Three 500 ml tins returned one at a time put back exactly what the order took
  let left = 3, back = 0;
  while (left > 0) { back += web.tinLitres(500, left) - web.tinLitres(500, left - 1); left--; }
  assert.equal(back, web.tinLitres(500, 3));
});

test("the vendor's form: one discount fills every tin, any price can differ", () => {
  let draft = paintDraftForMaster(master);
  assert.deepEqual(draft.sizes.map((s) => [s.ml, s.active, s.mrp, s.price]), [[1000, true, 244, 220], [4000, false, "", ""], [10000, false, "", ""], [20000, false, "", ""]]);
  draft = setTinMrp(draft, 4000, "1000");
  assert.equal(draft.sizes[1].price, 900);
  assert.equal(draft.sizes[1].active, true, "typing an MRP puts the tin on sale");
  draft = setAllDiscounts(draft, 20);
  assert.deepEqual(draft.sizes.slice(0, 2).map((s) => s.price), [195, 800]);
  assert.equal(sharedDiscount(draft), 20);
  draft = setTinPrice(draft, 4000, "750");
  assert.equal(sharedDiscount(draft), "");
  assert.match(checkPaintDraft(draft).error, /stock/);
  const { value } = checkPaintDraft({ ...draft, stockQty: "50" });
  assert.deepEqual([value.price, value.mrp, value.stockQty], [195, 244, 50]);
  assert.equal(paintDraftForMaster({ unit: "Bag", customPacks: null }), null);
});

test("a listing with one price starts from it, with its stock turned into litres", () => {
  const draft = paintDraftForListing({ unit: "20 Litre Bucket", price: 3000, mrp: 3500, stockQty: 5, tins: [4000, 20000] });
  assert.equal(draft.stockQty, 100);
  assert.deepEqual(draft.sizes.map((s) => [s.active, s.price]), [[false, ""], [true, 3000]]);
});

const listing = { id: "p1", name: "Style", unit: "1 L", stockQty: 25, tins: [1000, 4000, 20000], vendorId: "v1", paint: { sizes: [{ ml: 1000, price: 220, mrp: 244, active: true }, { ml: 4000, price: 860, mrp: 940, active: true }, { ml: 20000, price: 4000, mrp: 4400, active: false }] } };

test("cart lines follow the shop's price for that tin", () => {
  assert.ok(usesTinPicker(listing));
  assert.deepEqual(tinChoices(listing).map((t) => t.ml), [1000, 4000]);
  const four = { ...makePaintCartItem(listing, tinChoices(listing)[1]), qty: 2 };
  assert.deepEqual([four.id, four.productId, four.name, four.price], ["p1::4000ml", "p1", "Style (4L)", 860]);
  assert.equal(withLivePrice(four, [listing]), four);
  const dearer = { ...listing, paint: { sizes: [{ ml: 4000, price: 900, mrp: 940, active: true }] } };
  assert.equal(withLivePrice(four, [dearer]).price, 900);
  assert.equal(withLivePrice({ ...four, sizeMl: 1000 }, [dearer]).sizeUnavailable, true);
  const old = { id: "p1", price: 230, qty: 1 };
  assert.equal(withLivePrice(old, [listing]), old, "a line without a tin never takes the cheapest tin's price");
  assert.equal(tinsLeft(listing, tinChoices(listing)[1], [four]), 4, "17 litres left after 2 tins of 4");
});

test("a paint without tin prices still offers its one tin", () => {
  const single = { id: "p2", name: "Plain", unit: "1 Litre Can", price: 230, mrp: 244, stockQty: 3, tins: [1000, 4000] };
  const [tin] = tinChoices(single);
  const line = makePaintCartItem(single, tin);
  assert.deepEqual([line.id, line.sizeMl, line.price], ["p2", undefined, 230]);
  assert.equal(tinsLeft(single, tin, [{ id: "p2", qty: 2 }]), 1);
});
