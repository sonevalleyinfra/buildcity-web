import test from "node:test";
import assert from "node:assert/strict";
import { colourWords, findShades } from "./shadeSearch.js";
import { PAINT_SHADES } from "../../data/paintShades.js";
import { extraText, tierName } from "./shadeText.js";

const codes = (text, family) => findShades(PAINT_SHADES, { text, family }).map((s) => s.code);

test("a colour is found by its code, with or without the space, and by its name", () => {
  assert.deepEqual(codes("YR 2052"), ["YR 2052"]);
  assert.deepEqual(codes("yr2052"), ["YR 2052"]);
  assert.deepEqual(codes("2052"), ["YR 2052"]);
  assert.deepEqual(codes("picassos blue"), ["BB 5180"]);
  assert.deepEqual(codes("deep mustard"), ["YR 2052"]);
  assert.equal(codes("  ").length, PAINT_SHADES.length);
});

test("a colour is found by what people call it, in English and Hindi", () => {
  for (const [english, hindi] of [["blue", "neela"], ["green", "hara"], ["yellow", "peela"], ["red", "laal"], ["pink", "gulabi"], ["purple", "baingani"], ["white", "safed"]]) {
    assert.ok(codes(english).length > 0, english);
    assert.ok(codes(hindi).length > 0, hindi);
    assert.ok(codes(hindi).every((code) => codes(english).includes(code)), `${hindi} is ${english}`);
  }
  assert.ok(codes("blue").includes("BB 5046"));
  assert.deepEqual(["#FFFFFF", "#808080", "#B01C2E", "#0F2A5C", "#1E7A3C", "#000000"].map((hex) => colourWords(hex).split(" ")[0]), ["white", "grey", "red", "blue", "green", "grey"]);
});

test("the kind of colour narrows the search", () => {
  assert.ok(codes("", "Blues & Greens").length > 10);
  assert.deepEqual(codes("mustard", "Blues & Greens"), []);
  assert.deepEqual(codes("8765"), [], "not in the list: it is ordered by its code");
});

test("the extra is said in the same words everywhere", () => {
  const rates = { light: 0, medium: 50, dark: 1000 };
  assert.deepEqual([extraText(rates, "light"), extraText(rates, "medium"), extraText(rates, "dark", true), extraText(null, "dark")], ["No extra", "₹50 more a litre", "+₹1,000 a litre", "No extra"]);
  assert.equal(tierName("dark"), "Dark");
});
