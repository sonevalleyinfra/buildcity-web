// A photo that is gone from the picture storage never shows as a broken picture (issue #248): the gallery leaves it
// out, and where no photo is left the picture of the material stands in.
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, partnerToken } from "../api.mjs";
import { PRODUCT_NAME, runId } from "../state.mjs";

const STORAGE = "https://photos.example.com";
const photo = (name) => `${STORAGE}/${name}.webp`;
const SOME = { name: `E2E Photos Some ${runId()}`, photos: ["gone-1", "here-1", "gone-2", "here-2"] };
const NONE = { name: `E2E Photos None ${runId()}`, photos: ["gone-1", "gone-2", "gone-3"] };
const OWN_CATEGORY = `E2E Photos ${runId()}`;

const listingOf = async (name) => (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === name);
const broken = (area) => area.locator("img").evaluateAll((all) => all.filter((img) => img.complete && img.naturalWidth === 0).map((img) => img.src));
const loaded = (area) => area.locator("img").evaluateAll((all) => all.every((img) => img.complete && img.naturalWidth > 0));

test.beforeAll(async () => {
  const admin = await partnerToken(ADMIN);
  const { vendorId } = await listingOf(PRODUCT_NAME);
  const categoryId = async (name) =>
    ((await apiFetch("/api/v1/categories")).json.find((c) => c.name === name) ||
      (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name } })).json).id;
  const tins = { paintRates: { sizes: [{ ml: 1000, price: 200, mrp: 250, active: true }, { ml: 20000, price: 5000, mrp: 6000, active: true }] } };
  const products = [
    { ...SOME, category: OWN_CATEGORY, unit: "piece" },
    { ...NONE, category: "Paints", unit: "1 Litre Can", sizes: { availablePackSizes: ["20 Litre Bucket"] }, customPacks: tins },
  ];
  for (const { name, photos, category, unit, sizes, customPacks } of products) {
    const imageUrl = photos.map(photo).join(",");
    const made = await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name, brand: "E2E Photos", categoryId: await categoryId(category), unit, imageUrl, suggestedPrice: 250, customPacks: sizes } });
    expect(made.status, JSON.stringify(made.json)).toBe(201);
    const listed = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: made.json.id, vendorId, price: 200, mrp: 250, stockQty: 100, customPacks } });
    expect(listed.status, JSON.stringify(listed.json)).toBe(201);
  }
});

test.beforeEach(async ({ page, baseURL }) => {
  const picture = await (await fetch(`${baseURL}/categories/cement.webp`)).arrayBuffer();
  await page.route(`${STORAGE}/**`, (route) =>
    route.request().url().includes("/here-") ? route.fulfill({ contentType: "image/webp", body: Buffer.from(picture) }) : route.fulfill({ status: 404 })
  );
  await autoPickRegion(page, REGION_NAME);
});

test("the gallery shows only the photos that are there, small, big and over the whole screen", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/product/${(await listingOf(SOME.name)).id}`);
  const main = page.locator("main");
  await expect(main.getByRole("button", { name: /^Look closer at photo \d of 2$/ })).toHaveCount(2);
  await expect(main.getByRole("button", { name: /^Photo \d$/ })).toHaveCount(2);
  await expect.poll(() => broken(main)).toEqual([]);
  await page.screenshot({ path: info.outputPath("gallery-computer.png"), animations: "disabled" });

  await main.getByRole("button", { name: "Photo 2", exact: true }).click();
  await expect(main.getByRole("button", { name: "Photo 2", exact: true })).toHaveAttribute("aria-current", "true");
  await main.getByRole("button", { name: "Look closer at photo 2 of 2" }).click();
  const whole = page.getByRole("dialog", { name: `Photos of ${SOME.name}` });
  await expect(whole.locator("img")).toHaveCount(2);
  await expect.poll(() => loaded(whole)).toBe(true);
});

test("without any photo left there is one picture of the material", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/product/${(await listingOf(NONE.name)).id}`);
  const main = page.locator("main");
  await expect(main.getByRole("button", { name: "Look closer at the photo" }).locator("img")).toHaveAttribute("src", /^\/categories\//);
  await expect(main.getByRole("button", { name: /^Photo \d$/ })).toHaveCount(0);
  await expect.poll(() => broken(main)).toEqual([]);
  await page.screenshot({ path: info.outputPath("no-photo-computer.png"), animations: "disabled" });
});

test("Categories and the sheet of a paint show a picture as well", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/categories");
  const row = page.getByRole("group", { name: "Categories" });
  const own = row.getByRole("button", { name: OWN_CATEGORY });
  await own.scrollIntoViewIfNeeded();
  await expect.poll(() => loaded(own)).toBe(true);
  await page.screenshot({ path: info.outputPath("categories-phone.png"), animations: "disabled" });

  await page.goto(`/search?q=${encodeURIComponent(NONE.name)}`);
  await page.getByRole("button", { name: `Select a tin size of ${NONE.name}` }).first().click();
  const sheet = page.getByRole("dialog", { name: NONE.name });
  await expect(sheet).toBeVisible();
  await expect.poll(() => loaded(sheet)).toBe(true);
  await page.screenshot({ path: info.outputPath("tin-sheet-phone.png"), animations: "disabled" });
});
