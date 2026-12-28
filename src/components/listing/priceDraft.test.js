import test from "node:test";
import assert from "node:assert/strict";
import { EMPTY_PRICE, changedOffer, cleanCount, cleanMoney, newOffer, packPrice, previewOf, priceDraftOf, priceProblems, withPacks } from "./priceDraft.js";
import { cardFacts } from "../../utils/cardFacts.js";

const BAG = "50kg Bag";
const problemsIn = (draft, unit = BAG) => Object.entries(priceProblems(draft, unit)).filter(([, text]) => text);
const cement = {
  unit: BAG, categoryName: "Cement", name: "Prism OPC 43", price: 298, mrp: 331, stockQty: 900, bulkEnabled: true,
  customPacks: [{ qty: 50, price: 14650, mrp: 16550, label: "x", stock: 3 }, { qty: 20, price: 5955, mrp: 6620 }],
};

test("money and counts: what may be typed", () => {
  assert.equal(cleanMoney("₹1,250.505"), "1250.50");
  assert.equal(cleanMoney("007"), "7");
  assert.equal(cleanMoney("0.50"), "0.50");
  assert.equal(cleanMoney("abc"), "");
  assert.equal(cleanCount("7.5"), "7.5");
  assert.equal(cleanCount("-12"), "12");
});

test("an empty form asks for the price and the stock, not for the MRP", () => {
  assert.deepEqual(problemsIn(EMPTY_PRICE).map(([field]) => field), ["price", "stockQty"]);
  assert.deepEqual(problemsIn({ ...EMPTY_PRICE, price: "298", stockQty: "0" }), []);
  assert.deepEqual(problemsIn({ ...EMPTY_PRICE, price: "298", stockQty: "7.5" }).map(([field]) => field), ["stockQty"]);
});

test("no price above the MRP, for one unit and for a pack", () => {
  const draft = { ...EMPTY_PRICE, mrp: "331", price: "340", stockQty: "5", packsOn: true, packs: [20, 50], rate20: "332", rate50: "" };
  assert.deepEqual(problemsIn(draft), [
    ["price", "Can't be more than the MRP of ₹331."],
    ["rate20", "Can't be more than the MRP of ₹331."],
    ["rate50", "Enter your rate for 50 bags."],
  ]);
  assert.deepEqual(problemsIn({ ...draft, packsOn: false, price: "331" }), [], "packs that are switched off are not checked");
  assert.deepEqual(problemsIn({ ...draft, price: "300", packs: [] }).map(([field]) => field), ["packs"]);
});

test("a new pack starts at the price of one unit and keeps what was typed", () => {
  let draft = withPacks({ ...EMPTY_PRICE, price: "298" }, [50]);
  assert.equal(draft.rate50, "298");
  draft = withPacks({ ...draft, rate50: "290" }, [50, 20]);
  assert.deepEqual([draft.packs, draft.rate20, draft.rate50], [[20, 50], "298", "290"]);
  assert.equal(withPacks(withPacks(draft, [20]), [20, 50]).rate50, "290", "taken off and put back");
});

test("a new listing: no MRP means no discount, packs only when they are on", () => {
  const draft = { ...EMPTY_PRICE, price: "298.50", stockQty: "900" };
  assert.deepEqual(newOffer(draft, BAG), { price: 298.5, mrp: 298.5, stockQty: 900 });
  assert.deepEqual(newOffer({ ...draft, mrp: "331", packsOn: true, packs: [20], rate20: "290.25" }, BAG).customPacks, {
    bulkEnabled: true, packs: [{ label: "20 bags", qty: 20, price: 5805, mrp: 6620 }],
  });
});

test("a saved listing opens as it is and saves nothing by itself", () => {
  const draft = priceDraftOf(cement);
  assert.deepEqual([draft.mrp, draft.price, draft.stockQty, draft.packsOn, draft.packs], [331, 298, 900, true, [20, 50]]);
  assert.deepEqual([draft.rate20, draft.rate50], [297.75, 293]);
  assert.deepEqual(changedOffer(draft, cement), {});
  assert.deepEqual(problemsIn(draft), []);
});

test("only what was changed is sent, so sales made meanwhile keep their stock", () => {
  const draft = priceDraftOf(cement);
  assert.deepEqual(changedOffer({ ...draft, price: "295" }, cement), { price: 295 });
  assert.deepEqual(changedOffer({ ...draft, stockQty: "880" }, cement), { stockQty: 880 });
  assert.deepEqual(changedOffer({ ...draft, stockQty: "0" }, cement), { stockQty: 0 });
  const { customPacks, ...rest } = changedOffer({ ...draft, rate20: "290" }, cement);
  assert.deepEqual(rest, {});
  assert.deepEqual(customPacks.packs.map((p) => [p.qty, p.price]), [[20, 5800], [50, 14650]]);
  assert.deepEqual(changedOffer({ ...draft, packsOn: false }, cement), { customPacks: { bulkEnabled: false, packs: [] } });
});

test("a new MRP goes into the packs too; taking it away takes the discount away", () => {
  const draft = priceDraftOf(cement);
  const raised = changedOffer({ ...draft, mrp: "340" }, cement);
  assert.equal(raised.mrp, 340);
  assert.deepEqual(raised.customPacks.packs.map((p) => p.mrp), [6800, 17000]);
  const single = { ...cement, bulkEnabled: false, customPacks: [] };
  assert.deepEqual(changedOffer({ ...priceDraftOf(single), mrp: "" }, single), { mrp: 298 });
});

test("a listing without a discount: the MRP follows the price", () => {
  const plain = { unit: "Piece", price: 200, mrp: 200, stockQty: 8 };
  const draft = priceDraftOf(plain);
  assert.equal(draft.mrp, "");
  assert.deepEqual(changedOffer({ ...draft, price: "210" }, plain), { price: 210, mrp: 210 });
  assert.deepEqual(changedOffer({ ...draft, stockQty: "7" }, { ...plain, mrp: 150 }), { stockQty: 7 }, "an old MRP below the price doesn't block the stock");
});

test("an untouched pack keeps its price to the rupee", () => {
  const odd = { ...cement, customPacks: [{ qty: 3, price: 1000 }] };
  const draft = priceDraftOf(odd);
  assert.equal(draft.rate3, 333.33);
  assert.equal(packPrice(draft, 3, odd), 1000);
  assert.equal(packPrice({ ...draft, rate3: "333" }, 3, odd), 999);
});

test("the preview says what the shop's card will say", () => {
  const draft = priceDraftOf(cement);
  const facts = cardFacts(previewOf(draft, cement));
  assert.deepEqual([facts.price, facts.mrp, facts.from, facts.min], [293, 331, true, "Min 20 bags"]);
  const one = cardFacts(previewOf({ ...draft, packsOn: false }, cement));
  assert.deepEqual([one.price, one.off, one.from, one.min], [298, 10, false, ""]);
});
