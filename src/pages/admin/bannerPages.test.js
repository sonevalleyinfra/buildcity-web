import test from "node:test";
import assert from "node:assert/strict";
import { bannerPages, bannerProblems, pageName } from "./bannerPages.js";

const services = [{ id: "painting", name: "Painting services" }];
const good = { imageUrl: "https://res.cloudinary.com/x/image/upload/a.jpg", page: "/categories", other: "" };
const wrong = (changes) => Object.entries(bannerProblems({ ...good, ...changes })).filter(([, text]) => text).map(([name]) => name);

test("pages are named, and an address nobody named is shown as it is", () => {
  assert.equal(pageName("/mart/cement", services), "Cement");
  assert.equal(pageName("/services/painting", services), "Painting services");
  assert.equal(pageName("/rates", services), "Aaj ka rate");
  assert.equal(pageName("/calculator", services), "Home price calculator");
  assert.equal(pageName("/search?q=primer", services), "/search?q=primer");
  const paths = bannerPages(services).flatMap((g) => g.pages.map((p) => p.path));
  assert.equal(new Set(paths).size, paths.length);
});

test("a banner needs a picture from a secure address and leads to a real place", () => {
  assert.deepEqual(wrong({}), []);
  assert.deepEqual(wrong({ imageUrl: "" }), ["imageUrl"]);
  assert.deepEqual(wrong({ imageUrl: "http://example.com/a.jpg" }), ["imageUrl"]);
  assert.deepEqual(wrong({ page: "other", other: "/search?q=primer" }), []);
  for (const other of ["", "categories", "javascript:alert(1)", "//example.com", "http://example.com"]) assert.deepEqual(wrong({ page: "other", other }), ["other"], other);
});
