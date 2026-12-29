// "Shop by category" on the home page: each category opens a mart with everything on sale in it (issue #183).
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, partnerToken } from "../api.mjs";
import { PRODUCT_NAME, runId } from "../state.mjs";

const WIRE = `E2E Mart Wire ${runId()}`;
const ANGLE = `E2E Mart Angle ${runId()}`;

test.beforeAll(async () => {
  const admin = await partnerToken(ADMIN);
  const { vendorId } = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
  const steel =
    (await apiFetch("/api/v1/categories")).json.find((c) => c.name === "Steel") ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Steel" } })).json;
  for (const name of [WIRE, ANGLE]) {
    const master = await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name, brand: "Generic", categoryId: steel.id, unit: "kg", suggestedPrice: 80 } });
    const listing = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.json.id, vendorId, regionName: REGION_NAME, price: 80, stockQty: 100 } });
    expect(listing.status, JSON.stringify(listing.json)).toBe(201);
  }
});

test("a category opens its mart, which lists its products and remembers the sub-category", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/");
  const section = page.getByTestId("shop-by-category");
  const tiles = section.locator('a[href^="/mart/"]');
  await expect(section.getByRole("link", { name: /^Steel & TMT \d+ products/ })).toBeVisible();
  // What is on sale comes first, then others marked "Soon" until the rows of four are full
  await expect(section.getByRole("link", { name: "Electrical Soon" })).toBeVisible();
  const isSoon = (await section.getByRole("link", { name: /\d products?$|Soon$/ }).allInnerTexts()).map((text) => text.trim().endsWith("Soon"));
  expect(isSoon.length % 4).toBe(0);
  expect(isSoon.indexOf(true)).toBeGreaterThan(isSoon.lastIndexOf(false));
  await page.screenshot({ path: info.outputPath("home-phone.png"), animations: "disabled" });
  // Every name fits its tile on a small phone
  await page.setViewportSize({ width: 320, height: 640 });
  const cutOff = await tiles.evaluateAll((all) =>
    all.flatMap((a) => [...a.querySelectorAll("span")].filter((text) => text.scrollWidth > text.clientWidth + 1 || text.getBoundingClientRect().right > a.getBoundingClientRect().right)).map((text) => text.innerText)
  );
  expect(cutOff).toEqual([]);
  await page.screenshot({ path: info.outputPath("home-small.png"), animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: info.outputPath("home-computer.png"), animations: "disabled", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });

  await section.getByRole("link", { name: /^Steel & TMT/ }).click();
  await expect(page).toHaveURL(/\/mart\/steel$/);
  await expect(page.getByRole("heading", { name: "Steel & TMT Mart", level: 1 }).locator("visible=true")).toBeVisible();
  const product = (name) => page.locator('main a[href*="/product/"]').filter({ hasText: name });
  await expect(product(WIRE)).toBeVisible();
  await expect(product(ANGLE)).toBeVisible();
  await expect(product(PRODUCT_NAME)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("mart-phone.png"), animations: "disabled" });

  // Narrowed down, and still so after a visit to a product
  await page.getByRole("button", { name: /^Structural Steel/ }).click();
  await expect(product(WIRE)).toHaveCount(0);
  await product(ANGLE).click();
  await expect(page).toHaveURL(/\/product\//);
  await page.goBack();
  await expect(product(ANGLE)).toBeVisible();
  await expect(product(WIRE)).toHaveCount(0);

  // Adding from a mart shows the cart bar
  await page.getByRole("button", { name: `Add ${ANGLE} to cart` }).click();
  await expect(page.getByRole("link", { name: /View cart/ })).toBeVisible();
});

test("a mart with nothing on sale says so, and an unknown one leads to the categories", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/mart/hardware");
  await expect(page.getByRole("heading", { name: "Hardware coming soon" })).toBeVisible();
  await page.goto("/mart/nothing");
  await expect(page).toHaveURL(/\/categories$/);
});
