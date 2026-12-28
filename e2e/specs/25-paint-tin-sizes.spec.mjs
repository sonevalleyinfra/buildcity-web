// Paint with a price for each tin (issue #215, docs/rules.md section 8): vendor sets the prices -> DR approves ->
// the customer picks a tin and a quantity from the card's Select button -> order -> DR adds one for a shop.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, customerToken, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, STATE_DIR, runId } from "../state.mjs";

const PAINT = `E2E Emulsion ${runId()}`;
const PLAIN = `E2E Primer ${runId()}`;
const DR_PAINT = `E2E Enamel ${runId()}`;
const CATEGORY = "Paints";
const orders = [];

async function signIn(page, account, home) {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(account.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(account));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(home);
}

const listingOf = async (name) => (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === name);
const selectButton = (page, name) => page.getByRole("button", { name: `Select a tin size of ${name}` }).first();

test.describe.configure({ mode: "serial" });

test("vendor: one discount fills the price of every tin", async ({ page }, info) => {
  const admin = await partnerToken(ADMIN);
  const category =
    (await apiFetch("/api/v1/categories")).json.find((c) => c.name === CATEGORY) ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: CATEGORY } })).json;
  for (const name of [PAINT, PLAIN, DR_PAINT]) {
    const made = await apiFetch("/api/v1/master-products", {
      method: "POST",
      token: admin,
      body: { name, brand: "E2E Paints", categoryId: category.id, unit: "1 Litre Can", suggestedPrice: 250, customPacks: { availablePackSizes: ["4 Litre", "10 Litre", "20 Litre Bucket"] } },
    });
    expect(made.status).toBe(201);
  }
  // A paint whose shop has one price only, as every paint before this change
  const { vendorId } = await listingOf(PRODUCT_NAME);
  const master = (await apiFetch("/api/v1/master-products")).json.find((m) => m.name === PLAIN);
  expect((await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.id, vendorId, price: 230, mrp: 250, stockQty: 10 } })).status).toBe(201);

  await signIn(page, VENDOR, /\/vendor\/dashboard/);
  await page.getByRole("button", { name: "Add product" }).first().click();
  await page.setViewportSize({ width: 390, height: 900 });
  await page.locator("[id^=catalog-product-row-]").filter({ hasText: PAINT }).getByRole("button", { name: "Add", exact: true }).click();
  const form = page.getByTestId("paint-rate-form");
  await expect(form.getByLabel("1 L your price")).toHaveValue("225"); // the suggested ₹250 less 10%
  await form.getByLabel("4 L MRP").fill("1000");
  await expect(form.getByLabel("4 L your price")).toHaveValue("900");
  await expect(form.getByLabel("Sell the 4 L tin")).toBeChecked();
  await form.getByLabel("20 L MRP").fill("4500");
  await form.getByRole("button", { name: "20%", exact: true }).click();
  await expect(form.getByLabel("1 L your price")).toHaveValue("200");
  await expect(form.getByLabel("4 L your price")).toHaveValue("800");
  await form.getByLabel("20 L your price").fill("3500");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByRole("alert")).toContainText("total stock in whole litres");
  await form.getByLabel("Total stock in litres").fill("39");
  await form.screenshot({ path: info.outputPath("vendor-form.png") });
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText(`${PAINT} is sent for review.`)).toBeVisible();
});

test("DR sees every tin's price and approves; adding a paint for a shop asks for tins too", async ({ page }, info) => {
  await signIn(page, DR, /\/dr\/dashboard/);
  await page.getByRole("button", { name: /^Listings/ }).locator("visible=true").first().click();
  await page.getByPlaceholder(/Search product, vendor/).fill(PAINT);
  const summary = page.getByTestId("paint-rate-summary").locator("visible=true").first();
  await expect(summary).toContainText("1 L ₹200");
  await expect(summary).toContainText("20 L ₹3,500");
  await expect(page.getByText(/39 litres/).locator("visible=true").first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("dr-approval.png") });
  const saved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/v1/vendor/listings/"));
  await page.getByRole("button", { name: "Approve", exact: true }).locator("visible=true").first().click();
  expect((await saved).ok()).toBeTruthy();

  await page.getByRole("button", { name: "Add listing" }).locator("visible=true").first().click();
  const { vendor } = await listingOf(PRODUCT_NAME);
  await page.getByLabel("For which shop?").selectOption({ label: vendor.shopName });
  await page.locator("[id^=catalog-product-row-]").filter({ hasText: DR_PAINT }).getByRole("button", { name: "Add", exact: true }).click();
  const form = page.getByTestId("paint-rate-form");
  await form.getByLabel("4 L MRP").fill("900");
  await form.getByLabel("Total stock in litres").fill("100");
  await page.screenshot({ path: info.outputPath("dr-form.png") });
  const created = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/api/v1/vendor/listings"));
  await page.getByRole("button", { name: "Put on sale" }).click();
  const listing = await (await created).json();
  expect(listing.customPacks.paintRates.sizes.filter((s) => s.active).map((s) => [s.ml, s.price])).toEqual([[1000, 225], [4000, 810]]);
});

test.describe("customer", () => {
  test.use({ storageState: path.join(STATE_DIR, "customer.json"), viewport: { width: 390, height: 844 } });

  test.beforeAll(async () => {
    expect((await apiFetch("/api/v1/cart", { method: "PUT", token: customerToken(), body: { items: [] } })).status).toBe(200);
  });

  test("Select on the card: tin, quantity, live price, order", async ({ page }, info) => {
    await autoPickRegion(page, REGION_NAME);
    await page.goto(`/categories?cat=${CATEGORY}`);
    await expect(page.getByRole("button", { name: `Add ${PAINT} to cart` })).toHaveCount(0);
    await selectButton(page, PAINT).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("cards.png") });
    await selectButton(page, PAINT).click();

    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("radio")).toHaveCount(3); // 10 L has no price
    await expect(sheet.getByTestId("tin-total")).toContainText("₹200");
    await sheet.getByRole("radio", { name: /^4 L/ }).click();
    await sheet.getByRole("button", { name: "Increase quantity" }).click();
    await expect(sheet.getByTestId("tin-total")).toContainText("₹1,600");
    await page.waitForTimeout(400); // the sheet has finished sliding in
    await page.screenshot({ path: info.outputPath("sheet.png") });
    await sheet.getByRole("button", { name: "Add to Cart" }).click();
    await expect(sheet).toBeHidden();
    await expect(selectButton(page, PAINT)).toContainText("2 in cart");

    // A second size is its own line; 39 litres less 8 leaves one 20 litre tin
    await selectButton(page, PAINT).click();
    await sheet.getByRole("radio", { name: /^20 L/ }).click();
    await expect(sheet.getByRole("button", { name: "Increase quantity" })).toBeDisabled();
    await sheet.getByRole("button", { name: "Add to Cart" }).click();
    await expect(sheet).toBeHidden();

    await page.goto("/cart");
    await expect(page.getByText(`${PAINT} (4L)`)).toBeVisible();
    await expect(page.getByText(`${PAINT} (20L)`)).toBeVisible();
    await page.screenshot({ path: info.outputPath("cart.png"), fullPage: true });
    await page.goto("/checkout");
    await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);
    const response = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
    await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
    const body = await (await response).json();
    expect(body.success, JSON.stringify(body)).toBe(true);
    orders.push(body.order.id);
    expect(body.order.items.map((i) => [i.productName, i.quantity, Number(i.totalPrice)]).sort()).toEqual([[`${PAINT} (20L)`, 1, 3500], [`${PAINT} (4L)`, 2, 1600]].sort());
    await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
    expect((await listingOf(PAINT)).stockQty).toBe(11);

    await page.goto(`/orders/${body.order.id}`);
    await expect(page.getByText(`${PAINT} (4L)`).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath("order.png"), fullPage: true });
  });

  test("product page has the same picker; a tin too big for the stock can't be chosen; Buy Now works", async ({ page }, info) => {
    await autoPickRegion(page, REGION_NAME);
    await page.goto(`/product/${(await listingOf(PAINT)).id}`);
    const picker = page.getByTestId("tin-picker");
    await expect(picker.getByRole("radio", { name: /^20 L/ })).toBeDisabled();
    await picker.getByRole("radio", { name: /^4 L/ }).click();
    await page.screenshot({ path: info.outputPath("product.png") });
    await picker.getByRole("button", { name: "Buy Now" }).click();
    await expect(page).toHaveURL(/\/checkout/);
    await expect(page.getByText(`${PAINT} (4L)`)).toBeVisible();
  });

  test("a paint with one price: Select offers its one tin", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    await page.goto(`/categories?cat=${CATEGORY}`);
    await selectButton(page, PLAIN).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("radio")).toHaveCount(1);
    await sheet.getByRole("button", { name: "Increase quantity" }).click();
    await expect(sheet.getByTestId("tin-total")).toContainText("₹460");
    // The next test opens this cart on another device, so it has to reach the server
    const cartSaved = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/api/v1/cart") && r.request().postData().includes(PLAIN));
    await sheet.getByRole("button", { name: "Add to Cart" }).click();
    await expect(selectButton(page, PLAIN)).toContainText("2 in cart");
    await cartSaved;
  });
});

test("vendor gives an old listing its tin prices, and the customer's old cart line is flagged", async ({ page, browser }, info) => {
  await signIn(page, VENDOR, /\/vendor\/dashboard/);
  await page.getByRole("button", { name: /^(Products|My products)/ }).locator("visible=true").first().click();
  await page.getByRole("button", { name: `Edit ${PLAIN}` }).click();
  const form = page.getByTestId("paint-rate-form");
  await expect(form.getByLabel("1 L your price")).toHaveValue("230");
  await expect(form.getByLabel("Total stock in litres")).toHaveValue("10");
  await form.getByLabel("4 L MRP").fill("960");
  await page.screenshot({ path: info.outputPath("edit.png") });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Customers now see your changes.")).toBeVisible();

  const context = await browser.newContext({ storageState: path.join(STATE_DIR, "customer.json") });
  const customer = await context.newPage();
  await autoPickRegion(customer, REGION_NAME);
  await customer.goto("/cart");
  await expect(customer.getByText("Now sold by tin size. Remove this and choose a size.")).toBeVisible();
  await context.close();
});

test.afterAll(async () => {
  const admin = await partnerToken(ADMIN);
  for (const id of orders) await apiFetch(`/api/v1/orders/${id}/status`, { method: "PATCH", token: admin, body: { status: "CANCELLED" } });
  await apiFetch("/api/v1/cart", { method: "PUT", token: customerToken(), body: { items: [] } });
});
