import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { cleanProductImage, resolveProductImage } from "./productImage.js";

const file = (path) => new URL(`../../../../public${path}`, import.meta.url);

test("every picture the code names is in public/", () => {
  const named = readFileSync(new URL("./productImage.js", import.meta.url), "utf8").match(/\/categories\/[a-z_]+\.webp/g);
  assert.ok(named.length > 5);
  for (const path of new Set(named)) assert.ok(existsSync(file(path)), path);
});

test("a product without a photo gets the picture of its category", () => {
  assert.equal(cleanProductImage({ name: "Rungta Fe 550D TMT Bar", categoryName: "Steel" }), "/categories/rebars.webp");
  assert.equal(cleanProductImage({ name: "Dala Gitti", categoryName: "Sand & Aggregate" }), "/categories/crushed_stone.webp");
  assert.equal(cleanProductImage({ name: "Anchor accessories", categoryName: "Hardware" }), "/categories/hardware.webp");
  assert.equal(cleanProductImage(null), "/categories/cement.webp");
});

test("a ready picture saved as PNG is still found; photos stay as they are", () => {
  assert.equal(resolveProductImage("/categories/cement.png"), "/categories/cement.webp");
  assert.equal(cleanProductImage({ imageUrl: "/categories/paints.png" }), "/categories/paints.webp");
  const photo = "https://res.cloudinary.com/demo/image/upload/v1/categories/cement.png";
  assert.equal(resolveProductImage(photo), photo);
});
