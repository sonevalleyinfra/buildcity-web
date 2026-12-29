// Paint mixed in a colour (issue #241, docs/rules.md 8.5 to 8.7): the shop says what a colour costs -> the customer
// chooses one -> the same price in the sheet, the cart and the order -> the shop reads what to mix.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, VENDOR, apiFetch, customerToken, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, STATE_DIR, runId } from "../state.mjs";

const TINS = `E2E Colour Emulsion ${runId()}`;
const ONE = `E2E Colour Enamel ${runId()}`;
const PRIMER = `E2E Colour Primer ${runId()}`;
const CATEGORY = "Paints";
const orders = [];
let admin;
let vendorId;

const listingOf = async (name) => (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === name);
const saveRates = (token, rates) => apiFetch("/api/v1/vendor/colorant-rates", { method: "PUT", token, body: { vendorId, ...rates } });
const emptyCart = async () => expect((await apiFetch("/api/v1/cart", { method: "PUT", token: customerToken(), body: { items: [] } })).status).toBe(200);
const selectButton = (page, name) => page.getByRole("button", { name: `Select a tin size of ${name}` }).first();
const total = (page) => page.getByTestId("tin-total");

async function openPaint(page, name) {
  await page.goto(`/product/${(await listingOf(name)).id}`);
  await expect(page.getByTestId("tin-picker")).toBeVisible();
}

async function chooseColour(page, search, name) {
  await page.getByTestId("shade-picker").getByRole("button").first().click();
  const sheet = page.getByRole("dialog", { name: "Choose a colour" });
  await sheet.getByLabel("Search colours").fill(search);
  await sheet.getByRole("button", { name }).click();
  await expect(sheet).toBeHidden();
}

async function openProducts(page) {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(VENDOR.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(VENDOR));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/vendor\/dashboard/);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
  ({ vendorId } = await listingOf(PRODUCT_NAME));
  const category =
    (await apiFetch("/api/v1/categories")).json.find((c) => c.name === CATEGORY) ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: CATEGORY } })).json;
  const tins = { paintRates: { sizes: [{ ml: 1000, price: 200, mrp: 250, active: true }, { ml: 20000, price: 5000, mrp: 6000, active: true }] } };
  for (const [name, more] of [[TINS, { customPacks: tins, stockQty: 100 }], [ONE, { stockQty: 10 }], [PRIMER, { stockQty: 10 }]]) {
    const made = await apiFetch("/api/v1/master-products", {
      method: "POST", token: admin,
      body: { name, brand: "E2E Paints", categoryId: category.id, unit: "1 Litre Can", suggestedPrice: 250, customPacks: { availablePackSizes: ["20 Litre Bucket"] } },
    });
    expect(made.status).toBe(201);
    const listed = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: made.json.id, vendorId, price: 200, mrp: 250, ...more } });
    expect(listed.status, JSON.stringify(listed.json)).toBe(201);
  }
  expect((await saveRates(admin, { light: "", medium: "", dark: "" })).status).toBe(200);
  await emptyCart();
});

test("a shop that hasn't said what a colour costs sells its paint as it comes", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await openPaint(page, TINS);
  await expect(page.getByTestId("shade-picker")).toHaveCount(0);
});

test("the shop sets what a colour costs, and a wrong number is said at its field", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openProducts(page);
  await page.getByRole("button", { name: /^(Products|My products)/ }).locator("visible=true").first().click();
  const card = page.getByTestId("mixed-colours");
  await expect(card).toContainText("Customers can't choose a colour yet");
  await card.getByRole("button", { name: "Set the rates for mixed colours" }).click();
  await page.getByLabel(/^Light colour/).fill("15");
  await page.getByLabel(/^Medium colour/).fill("5000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Enter a number from 0 to 1000.")).toBeVisible();
  await expect(page.getByText("Enter the extra for dark colours too. Enter 0 if they cost the same.")).toBeVisible();
  await page.getByLabel(/^Medium colour/).fill("50");
  await page.getByLabel(/^Dark colour/).fill("150");
  await expect(page.getByTestId("colour-example")).toContainText("₹8,000"); // the 20 litre tin in a dark colour
  await page.screenshot({ path: info.outputPath("rates.png") });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved. Customers can choose a colour for your paints.")).toBeVisible();
  await expect(card).toContainText("Light ₹15, medium ₹50 and dark ₹150 more a litre");
  expect((await listingOf(TINS)).vendor.colorantRates).toEqual({ light: 15, medium: 50, dark: 150 });
});

test.describe("customer", () => {
  test.use({ storageState: path.join(STATE_DIR, "customer.json"), viewport: { width: 390, height: 844 } });

  test("the price of a colour is the same on the page, in the cart and on the order", async ({ page }, info) => {
    await autoPickRegion(page, REGION_NAME);
    // From the card: two sheets on top of each other, and Back or Escape closes only the upper one
    await page.goto(`/categories?cat=${CATEGORY}`);
    await selectButton(page, TINS).click();
    await page.getByRole("radio", { name: /^20 L/ }).click();
    await page.getByTestId("shade-picker").getByRole("button").first().click();
    const sheet = page.getByRole("dialog", { name: "Choose a colour" });
    await expect(sheet.getByText("₹150 more a litre")).toBeVisible();
    await page.screenshot({ path: info.outputPath("colours.png") });
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("tin-picker")).toBeVisible();
    await page.getByTestId("shade-picker").getByRole("button").first().click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("tin-picker")).toBeVisible();
    await chooseColour(page, "mustard", /Deep Mustard/);
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await expect(total(page)).toContainText("₹16,000");
    await page.getByRole("button", { name: "Add to Cart" }).last().click();
    await expect(selectButton(page, TINS)).toContainText("2 in cart");

    // A colour that isn't in the list, by its code
    await openPaint(page, TINS);
    await page.getByTestId("shade-picker").getByRole("button").first().click();
    await sheet.getByLabel("Search colours").fill("asian 8765");
    await sheet.getByRole("button", { name: "Use this colour" }).click();
    await expect(sheet.getByText("Say how dark the colour is.")).toBeVisible();
    await sheet.getByRole("radio", { name: /^Medium/ }).click();
    await sheet.getByRole("button", { name: "Use this colour" }).click();
    await expect(sheet).toBeHidden();
    await expect(total(page)).toContainText("₹250");
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    // And back to white
    await page.getByTestId("shade-picker").getByRole("button").first().click();
    await sheet.getByRole("button", { name: /^White As it comes/ }).click();
    await expect(sheet).toBeHidden();
    await expect(total(page)).toContainText("₹200");
    await page.getByRole("button", { name: "Add to Cart" }).first().click();

    // A paint with one price: two colours are two lines
    await openPaint(page, ONE);
    await chooseColour(page, "BB 5046", /Kutchi Night/);
    await expect(total(page)).toContainText("₹350");
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    await chooseColour(page, "alabaster", /Alabaster/);
    await expect(total(page)).toContainText("₹215");
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    // Primer takes no colour
    await openPaint(page, PRIMER);
    await expect(page.getByTestId("shade-picker")).toHaveCount(0);

    await page.goto("/cart");
    for (const colour of ["YR 2052 Deep Mustard", "ASIAN 8765 (medium)", "BB 5046 Kutchi Night", "WW 0012 Alabaster"]) await expect(page.getByText(`Colour: ${colour}`)).toBeVisible();
    await expect(page.getByText("White, as it comes")).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("cart.png"), fullPage: true });
    await page.goto("/checkout");
    await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);
    const response = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
    await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
    const body = await (await response).json();
    expect(body.success, JSON.stringify(body)).toBe(true);
    orders.push(body.order.id);
    await expect(page.getByText("Order placed", { exact: true })).toBeVisible(); // by then the cart is empty
    expect(body.order.items.map((i) => [i.productName, i.quantity, Number(i.totalPrice)]).sort()).toEqual([
      [`${TINS} (20L), colour YR 2052 Deep Mustard`, 2, 16000],
      [`${TINS} (1L), colour ASIAN 8765 (medium)`, 1, 250],
      [`${TINS} (1L)`, 1, 200],
      [`${ONE}, colour BB 5046 Kutchi Night`, 1, 350],
      [`${ONE}, colour WW 0012 Alabaster`, 1, 215],
    ].sort());
    const goods = body.order.items.reduce((sum, i) => sum + Number(i.totalPrice), 0);
    expect(goods).toBe(17015);
    expect(Number(body.order.total ?? body.order.totalAmount)).toBeGreaterThanOrEqual(goods);
    expect((await listingOf(TINS)).stockQty).toBe(58);
    expect((await listingOf(ONE)).stockQty).toBe(8);

    await page.goto(`/orders/${body.order.id}`);
    await expect(page.getByText("Colour: YR 2052 Deep Mustard")).toBeVisible();
    await page.screenshot({ path: info.outputPath("order.png"), fullPage: true });
  });

  test("a colour the shop stopped mixing is said on the cart line", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    await openPaint(page, ONE);
    await chooseColour(page, "BB 5046", /Kutchi Night/);
    const saved = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().endsWith("/api/v1/cart") && r.request().postData().includes("BB 5046"));
    await page.getByRole("button", { name: "Add to Cart" }).first().click();
    await saved;
    expect((await saveRates(admin, { light: "", medium: "", dark: "" })).status).toBe(200);
    await page.goto("/cart");
    await expect(page.getByText("The shop doesn't mix this colour now. Remove this and choose again.")).toBeVisible();
    await openPaint(page, ONE);
    await expect(page.getByTestId("shade-picker")).toHaveCount(0);
  });
});

test("the shop reads on the order what it has to mix", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openProducts(page);
  const card = page.locator(`#vendor-order-${orders[0]}`);
  await expect(card.getByText("Colour: YR 2052 Deep Mustard")).toBeVisible();
  await expect(card.getByText("Colour: ASIAN 8765 (medium)")).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("shop.png") });
});

test.afterAll(async () => {
  for (const id of orders) await apiFetch(`/api/v1/orders/${id}/status`, { method: "PATCH", token: admin, body: { status: "CANCELLED" } });
  await saveRates(admin, { light: "", medium: "", dark: "" });
  await emptyCart();
});
