// A signed-in vendor sees every shop's products on the shop pages, and only their own in the dashboard.
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, VENDOR, apiFetch, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, runId } from "../state.mjs";

const OTHER_PRODUCT = `E2E Other Shop Paint ${runId()}`;
const OTHER_SHOP = `E2E Other Shop ${runId()}`;
// Same made-up range as the seeded accounts (10000xxxxx), kept apart from the customer's number
const otherShopPhone = `10000${String((parseInt(runId(), 36) + 50021) % 100000).padStart(5, "0")}`;

let admin;
let otherVendorId;

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
  const categories = (await apiFetch("/api/v1/categories")).json;
  const category =
    categories.find((c) => c.name === "Paints") ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Paints" } })).json;
  const vendor = await apiFetch("/api/v1/vendors", {
    method: "POST",
    token: admin,
    body: { shopName: OTHER_SHOP, phone: otherShopPhone, password: `other-shop-${runId()}`, regionName: REGION_NAME },
  });
  expect(vendor.ok, JSON.stringify(vendor.json)).toBe(true);
  otherVendorId = vendor.json.id || vendor.json.vendor?.id;
  const master = await apiFetch("/api/v1/master-products", {
    method: "POST",
    token: admin,
    body: { name: OTHER_PRODUCT, brand: "Asian Paints", categoryId: category.id, unit: "Bucket", suggestedPrice: 900 },
  });
  expect(master.status, JSON.stringify(master.json)).toBe(201);
  const listing = await apiFetch("/api/v1/vendor/listings", {
    method: "POST",
    token: admin,
    body: { masterProductId: master.json.id, vendorId: otherVendorId, regionName: REGION_NAME, price: 900, stockQty: 50 },
  });
  expect(listing.status, JSON.stringify(listing.json)).toBe(201);
});

test.afterAll(async () => {
  if (otherVendorId) await apiFetch(`/api/v1/vendors/${otherVendorId}`, { method: "DELETE", token: admin });
});

test("a signed-in vendor sees other shops' products on the homepage, not in the dashboard", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(VENDOR.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(VENDOR));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/vendor\/dashboard/);

  // Homepage after a full load: the other shop's brand is on sale, not "Soon", and its product is listed
  const sync = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/cloud-sync" && r.ok());
  await page.goto("/");
  await sync;
  const brand = page.getByRole("link").filter({ hasText: "Asian Paints" }).first();
  await expect(brand).toBeVisible();
  await expect(brand).not.toContainText("Soon");
  await expect(page.getByText(OTHER_PRODUCT).first()).toBeVisible();

  // Coming back to the tab syncs the vendor's own data again; the homepage must not shrink to it
  await page.waitForTimeout(5500);
  const resync = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/cloud-sync" && r.ok());
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await resync;
  await expect(page.getByText(OTHER_PRODUCT).first()).toBeVisible();

  await page.goto("/categories?cat=Paints");
  await expect(page.getByRole("link").filter({ hasText: OTHER_PRODUCT }).first()).toBeVisible();

  // The dashboard still lists only this vendor's own products
  await page.goto("/vendor/dashboard");
  await page.getByRole("button", { name: /^Products/ }).first().click();
  await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible();
  await expect(page.getByText(OTHER_PRODUCT)).toHaveCount(0);
});
