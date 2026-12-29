// Cement with bulk rates on is sold only in packs (issue #174).
// A customer orders a bulk pack and plain steel; the vendor gets the real number of bags (issue #96).
// A pack above the MRP of its bags is not for customers, and its shop is told (issue #254).
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, VENDOR, apiFetch, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, STATE_DIR, runId } from "../state.mjs";

// The seeded product is not in the Cement category, so it still sells single units next to packs
const CEMENT = `E2E Packs Cement ${runId()}`;
const WIRE = `E2E Binding Wire ${runId()}`;
let vendor;
let cement;
let packCement;

// Five packs with prices as long as the real ones
const MORE_PACKS = [[20, 7600, 8000], [50, 18900, 20000], [100, 37500, 40000]].map(([qty, price, mrp]) => ({ label: `50 kg, Pack of ${qty}`, qty, price, mrp, stock: 100 }));
const setPacks = (bulkEnabled, id = cement.id) =>
  apiFetch(`/api/v1/vendor/listings/${id}`, {
    method: "PATCH",
    token: vendor,
    body: { bulkEnabled, customPacks: { bulkEnabled, packs: bulkEnabled ? [{ label: "50 kg, Pack of 5", qty: 5, price: 1862, mrp: 2000, stock: 100 }, { label: "50 kg, Pack of 10", qty: 10, price: 3900, mrp: 4000, stock: 100 }, ...(id === cement.id ? [] : MORE_PACKS)] : [] } },
  });

test.use({ storageState: path.join(STATE_DIR, "customer.json") });

test.beforeAll(async () => {
  vendor = await partnerToken(VENDOR);
  const admin = await partnerToken(ADMIN);
  cement = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
  expect((await setPacks(true)).status).toBe(200);
  const cementCategory =
    (await apiFetch("/api/v1/categories")).json.find((c) => c.name === "Cement") ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Cement" } })).json;
  const cementMaster = (await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name: CEMENT, categoryId: cementCategory.id, unit: "Bag", suggestedPrice: 400 } })).json;
  packCement = (await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: cementMaster.id, vendorId: cement.vendorId, price: 400, mrp: 420, stockQty: 1000 } })).json;
  expect((await setPacks(true, packCement.id)).status).toBe(200);
  const steel =
    (await apiFetch("/api/v1/categories")).json.find((c) => c.name === "Steel") ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Steel" } })).json;
  const master = (await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name: WIRE, categoryId: steel.id, unit: "kg", suggestedPrice: 80 } })).json;
  const listed = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.id, vendorId: cement.vendorId, price: 80, stockQty: 100 } });
  expect(listed.status).toBe(201);
});

test.afterAll(async () => {
  await setPacks(false);
  await setPacks(false, packCement.id);
});

test("cement in packs: lowest price per bag, and no way to add a single bag", async ({ page }, info) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/categories?cat=Cement");
  const card = page.locator("[data-storefront]").filter({ has: page.getByRole("link", { name: `Select a quantity of ${CEMENT}` }) }).last();
  await expect(card).toContainText("From₹372.40");
  await expect(page.getByRole("button", { name: `Add ${CEMENT} to cart` })).toHaveCount(0);
  await card.screenshot({ path: info.outputPath("card.png") });
  await card.getByRole("link", { name: /Select a quantity/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: CEMENT, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select quantity" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Add to Cart|Buy Now/ })).toHaveCount(0);
  await expect(page.getByTestId("pack-list").getByRole("button")).toHaveCount(5);
  // Every price stays inside its own box
  for (const width of [320, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    const spilling = await page.getByTestId("pack-list").getByRole("button").evaluateAll((boxes) =>
      boxes.filter((box) => {
        const b = box.getBoundingClientRect();
        return [...box.querySelectorAll("span")].some((el) => { const r = el.getBoundingClientRect(); return r.left < b.left || r.right > b.right; });
      }).map((box) => box.innerText)
    );
    expect(spilling, `${width}px wide`).toEqual([]);
    if (width !== 390) await page.getByTestId("pack-list").screenshot({ path: info.outputPath(`packs-${width}.png`) });
  }
  await expect(page.getByText("₹372.40").first()).toBeVisible();
  // Each quantity leads with the price of one bag, with its total under the quantity
  await expect(page.getByRole("button", { name: /^5 bags/ })).toContainText("Total ₹1,862₹372.40 / bag");
  await page.setViewportSize({ width: 390, height: 1100 });
  await page.screenshot({ path: info.outputPath("before.png") });
  await page.getByRole("button", { name: "Select quantity" }).click();
  await page.getByRole("button", { name: /^10 bags/ }).click();
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await expect(page.getByText("Total for 20 bags")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Cart", exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("after.png") });
});

test("a single bag already in the cart must be swapped for a pack", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await setPacks(false, packCement.id);
  await page.goto("/categories?cat=Cement");
  await page.getByRole("button", { name: `Add ${CEMENT} to cart` }).first().click();
  await setPacks(true, packCement.id);
  await page.goto("/cart");
  await expect(page.getByText(/Sold only in packs now/)).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON().items.length === 0);
  await page.getByRole("button", { name: `Remove ${CEMENT}` }).click();
  await expect(page.getByText(/Sold only in packs now/)).toHaveCount(0);
  await saved; // the emptied cart is saved before the next test
});

test("a pack of 5 and binding wire can be ordered", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  const open = async (name) => {
    await page.goto(`/search?q=${encodeURIComponent(name)}`);
    await page.locator('a[href*="/product/"]').filter({ hasText: name }).first().click();
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  };
  const add = async () => {
    await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
    await expect(page.getByRole("button", { name: /Added to Cart/ })).toBeVisible();
  };
  await open(PRODUCT_NAME);
  await page.getByRole("button", { name: /^5 bags/ }).click();
  await add();
  await open(WIRE);
  await add();

  await page.goto("/cart");
  await expect(page.getByText("₹1,991").first()).toBeVisible();
  await page.getByRole("button", { name: /Proceed to Checkout/ }).click();
  await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);
  const response = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  const body = await (await response).json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  const lines = body.order.items.map((i) => [i.productName, i.quantity, Number(i.totalPrice)]);
  expect(lines).toEqual(expect.arrayContaining([[PRODUCT_NAME, 5, 1862], [WIRE, 1, 80]]));

  await page.getByRole("link", { name: "View order" }).click();
  await expect(page.getByText("5 × ₹372.40")).toBeVisible();
  await expect(page.getByText("₹1,862").first()).toBeVisible();
});

test("a pack above the MRP of its bags: customers don't get it, and the shop reads why", async ({ page, browser }, info) => {
  const sellHundredFor = async (price) => {
    const body = { bulkEnabled: true, customPacks: { bulkEnabled: true, packs: [{ qty: 10, price: 3900 }, { qty: 100, price }] } };
    expect((await apiFetch(`/api/v1/vendor/listings/${packCement.id}`, { method: "PATCH", token: vendor, body })).status).toBe(200);
  };
  await sellHundredFor(37500);
  await page.setViewportSize({ width: 390, height: 844 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto(`/product/${packCement.id}`);
  await page.getByRole("button", { name: /^100 bags/ }).click();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("button", { name: /Added to Cart/ })).toBeVisible();

  await sellHundredFor(375000); // a zero too many
  await page.goto("/cart");
  await expect(page.getByText("This pack is not sold now. Remove this and choose another.")).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON().items.length === 0);
  await page.getByRole("button", { name: new RegExp(`^Remove ${CEMENT}`) }).click();
  await saved;
  await page.goto(`/product/${packCement.id}`);
  await expect(page.getByText("This shop sells it 10 bags at a time.")).toBeVisible();
  await expect(page.getByText(/100 bags|3,75,000/)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("customer.png"), animations: "disabled" });

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 } });
  const shop = await context.newPage();
  await autoPickRegion(shop, REGION_NAME);
  await shop.goto("/vendor/login");
  await shop.getByPlaceholder("10-digit number").fill(VENDOR.phone);
  await shop.getByPlaceholder("Enter password").fill(passwordFor(VENDOR));
  await shop.getByRole("button", { name: "Sign in" }).click();
  await shop.getByRole("button", { name: /^Products/ }).locator("visible=true").first().click();
  const row = shop.getByTestId("vendor-product").filter({ hasText: CEMENT });
  await expect(row).toContainText("100 bags ₹3,75,000");
  await expect(row).toContainText("100 bags for ₹3,75,000 is more than their MRP of ₹42,000. Customers don't see this pack.");
  await row.scrollIntoViewIfNeeded();
  await shop.screenshot({ path: info.outputPath("shop.png"), animations: "disabled" });
  await context.close();
});
