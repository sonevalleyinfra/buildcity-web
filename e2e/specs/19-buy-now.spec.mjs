// Buy Now for a new visitor: type the quantity, log in, order once. And a sold-out product can't be bought (issue #195).
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, partnerToken } from "../api.mjs";
import { OTP, PRODUCT_NAME, customerPhone, runId } from "../state.mjs";

const BRICK = `E2E Brick ${runId()}`;
let brick;
let admin;
const setStock = (stockQty) => apiFetch(`/api/v1/vendor/listings/${brick.id}`, { method: "PATCH", token: admin, body: { stockQty } });

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
  const { listings, categories } = (await apiFetch("/api/v1/public-catalog")).json;
  const vendorId = listings.find((l) => l.name === PRODUCT_NAME).vendorId;
  const master = (await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name: BRICK, categoryId: categories[0].id, unit: "Piece", suggestedPrice: 8 } })).json;
  const made = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.id, vendorId, price: 8, mrp: 8, stockQty: 600 } });
  expect(made.status, JSON.stringify(made.json)).toBe(201);
  brick = made.json;
});

test("Buy Now keeps the product through login, and a refresh after ordering can't order it again", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto(`/product/${brick.id}`);
  const quantity = page.getByRole("textbox", { name: "Quantity" });
  await quantity.fill("9999");
  await quantity.press("Enter");
  await expect(quantity).toHaveValue("600"); // no more than the shop has
  await quantity.fill("500");
  await page.getByRole("button", { name: "Buy Now" }).click();

  await expect(page).toHaveURL(/\/login/);
  await page.getByPlaceholder("Enter 10-digit mobile number").fill(customerPhone());
  const otpSent = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/v1/auth/otp/request");
  await page.getByRole("button", { name: "Continue with OTP" }).click();
  await otpSent;
  await page.getByPlaceholder("Enter 6-digit OTP").fill(OTP);
  await page.getByRole("button", { name: "Verify & Login" }).click();

  await expect(page).toHaveURL(/\/checkout/);
  await expect(page.getByText(BRICK)).toBeVisible();
  await expect(page.getByText("Qty: 500")).toBeVisible();
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/cart/); // nothing left to order
  await expect(page.getByText(BRICK)).toHaveCount(0);
});

test("a product with no stock says so and can't be bought", async ({ page }) => {
  expect((await setStock(0)).status).toBe(200);
  await autoPickRegion(page, REGION_NAME);
  await page.goto(`/product/${brick.id}`);
  await expect(page.getByRole("button", { name: "Out of stock" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Buy Now" })).toHaveCount(0);
  await expect(page.getByText("No reviews yet").first()).toBeVisible();
  await expect(page.getByText("5.0")).toHaveCount(0);
});
