// A vendor disables a product, hides it from their list and puts it back on sale.
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, VENDOR, apiFetch, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, runId } from "../state.mjs";

// Long, and cheaper than its MRP, like the real names and prices
const NAME = `Asian Paints Royale Health Shield Luxury Emulsion ${runId()}`;
let listingId;

test.beforeAll(async () => {
  const admin = await partnerToken(ADMIN);
  const seeded = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
  const master = (await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name: NAME, brand: "Asian Paints", categoryId: seeded.categoryId, unit: "1 Litre Can", suggestedPrice: 378 } })).json;
  const listing = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.id, vendorId: seeded.vendorId, regionName: REGION_NAME, price: 378, mrp: 420, stockQty: 100 } });
  expect(listing.status, JSON.stringify(listing.json)).toBe(201);
  listingId = listing.json.id;
});

const onSale = async () => (await apiFetch("/api/v1/public-catalog")).json.listings.some((l) => l.id === listingId);

test("a vendor disables a product after confirming, hides it, and enables it again", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(VENDOR.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(VENDOR));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/vendor\/dashboard/);
  await page.getByRole("button", { name: /^Products/ }).locator("visible=true").first().click();

  const rows = page.getByTestId("vendor-product");
  const row = rows.filter({ hasText: NAME });
  const button = (action) => row.getByRole("button", { name: `${action} ${NAME}` });
  const hide = page.getByRole("button", { name: "Hide disabled products (1)" });
  await expect(row).toContainText("Live");
  await expect(hide).toHaveCount(0);

  // Saying no changes nothing
  await button("Disable").click();
  await expect(page.getByRole("alertdialog")).toContainText("Disable this product?");
  await page.screenshot({ path: info.outputPath("confirm.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Keep it live" }).click();
  await expect(row).toContainText("Live");
  expect(await onSale()).toBe(true);

  await button("Disable").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Disable", exact: true }).click();
  await expect(button("Enable")).toBeVisible();
  await expect(row).toContainText("Disabled");
  await expect(rows.last()).toContainText(NAME);
  expect(await onSale()).toBe(false);
  await page.screenshot({ path: info.outputPath("list-phone.png"), fullPage: true, animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: info.outputPath("list-computer.png"), fullPage: true, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });

  // The rest of the row still opens the listing
  await row.getByRole("button", { name: `Edit ${NAME}` }).click({ position: { x: 120, y: 20 } });
  await expect(page.getByRole("dialog")).toContainText("Disabled");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // Hidden, also after a reload
  await hide.click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: /^Products/ }).locator("visible=true").first().click();
  await expect(rows.first()).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Show disabled products (1)" }).click();

  await button("Enable").click();
  await expect(row).toContainText("Live");
  await expect(button("Disable")).toBeVisible();
  expect(await onSale()).toBe(true);
});
