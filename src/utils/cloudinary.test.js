import test from "node:test";
import assert from "node:assert/strict";
import { cldImage, cldSrcSet } from "./cloudinary.js";

const base = "https://res.cloudinary.com/demo/image/upload/";

test("a Cloudinary picture is asked for at the given width", () => {
  assert.equal(cldImage(`${base}v123/banner.png`, 640), `${base}f_auto,q_auto,c_limit,w_640/v123/banner.png`);
  assert.equal(cldImage(`${base}steel_bars.jpg`, 400), `${base}f_auto,q_auto,c_limit,w_400/steel_bars.jpg`); // no version, underscore in the name
  assert.equal(cldImage(`${base}shop/bag.jpg`, 400), `${base}f_auto,q_auto,c_limit,w_400/shop/bag.jpg`); // in a folder
});

test("other links are left exactly as they are", () => {
  assert.equal(cldImage("/categories/cement.webp", 400), "/categories/cement.webp");
  assert.equal(cldImage("https://example.com/a.jpg", 400), "https://example.com/a.jpg");
  assert.equal(cldImage(`${base}w_200,c_fill/v1/a.jpg`, 400), `${base}w_200,c_fill/v1/a.jpg`); // already sized
  assert.equal(cldImage(undefined, 400), undefined);
  assert.equal(cldImage("", 400), "");
});

test("the srcset lists each width, and is absent for other links", () => {
  assert.equal(
    cldSrcSet(`${base}v1/a.jpg`, [640, 1280]),
    `${base}f_auto,q_auto,c_limit,w_640/v1/a.jpg 640w, ${base}f_auto,q_auto,c_limit,w_1280/v1/a.jpg 1280w`
  );
  assert.equal(cldSrcSet("/local.png", [640]), undefined);
});
