import path from "node:path";
import { test, expect } from "../fixtures.mjs";
import { PRODUCT_NAME, REGION_NAME, STATE_DIR, customerPhone, runId, writeState } from "../state.mjs";

test.use({ storageState: path.join(STATE_DIR, "customer.json") });

test("customer browses, adds to cart and places a COD order", async ({ page }) => {
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("button", { name: "Logout" })).toBeVisible();

  // One served district: the navbar shows it, and there is no picker to open.
  await expect(header.getByText(REGION_NAME)).toBeVisible();
  await expect(header.getByRole("button", { name: /Delivery location/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Choose Delivery Location" })).toHaveCount(0);

  // Home -> category -> product
  await page.getByTestId("shop-by-category").getByRole("link", { name: /^E2E Category/ }).click();
  await expect(page).toHaveURL(/\/categories\?cat=E2E/);

  await page.getByRole("link").filter({ hasText: PRODUCT_NAME }).first().click();
  await expect(page).toHaveURL(/\/product\//);
  await expect(page.getByRole("heading", { level: 1, name: PRODUCT_NAME, exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("button", { name: /Added to Cart/ })).toBeVisible();

  // Cart -> checkout
  await header.locator('a[href="/cart"]').click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible();
  await page.getByRole("button", { name: /Proceed to Checkout/ }).click();
  await expect(page).toHaveURL(/\/checkout$/);

  // New delivery address in the selected region (city is locked to it). Addresses on Lanka Road used to vanish here (#224).
  const street = `House No. 12, Lanka Road, ${runId()}`;
  await page.getByPlaceholder("e.g. Ramesh Kumar").fill("Playwright Customer");
  await page.getByPlaceholder("10-digit mobile number").fill(customerPhone());
  await page.getByPlaceholder(/Plot No\. 45/).fill(street);
  await expect(page.locator('input[type="text"][readonly]')).toHaveValue(REGION_NAME);
  // The pincode is still missing: the page says so under that field
  await page.getByRole("button", { name: "Save this address" }).click();
  await expect(page.getByText("Please enter a 6-digit pincode.")).toBeVisible();
  await page.getByLabel("Pincode").fill("221005");
  await page.getByRole("button", { name: "Save this address" }).click();
  await expect(page.getByText(street).first()).toBeVisible();
  await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);

  // Pay with COD (the only method) and place the order.
  await expect(page.getByRole("radio", { name: /Cash on Delivery/ })).toBeChecked();
  const orderResponse = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout"
  );
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  const res = await orderResponse;
  expect(res.ok()).toBeTruthy();
  const created = await res.json();
  expect(created.success).toBe(true);

  await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
  expect(created.order.orderNumber).toMatch(/^\d{6}-\d{4}$/);
  await expect(page.getByText(`#${created.order.orderNumber}`, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "View order" }).click();
  await expect(page).toHaveURL(/\/orders\/[^/]+$/);
  const orderId = decodeURIComponent(new URL(page.url()).pathname.split("/").pop());
  expect(orderId).toBe(created.order.id);

  writeState({ orderId });
});
