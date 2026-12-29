// TMT bars: vendor rates by thickness -> DR approval -> orders below and at the delivery limit.
// Amounts follow docs/rules.md section 6.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, partnerToken, passwordFor } from "../api.mjs";
import { STATE_DIR, runId } from "../state.mjs";

const NAME = `E2E TMT ${runId()}`;
const orders = [];

async function signIn(page, account, home) {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(account.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(account));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(home);
}

async function addToCart(page, productId, mm, kg) {
  await page.goto(`/product/${productId}`);
  await page.getByRole("group", { name: "Thickness" }).getByRole("radio", { name: new RegExp(`^${mm} mm`) }).check();
  await page.getByLabel("quantity in kg", { exact: true }).fill(String(kg));
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("button", { name: /Added/ }).first()).toBeVisible();
}

// Cart -> checkout -> placed order, as the server saved it
async function placeOrder(page, { cartTotal }) {
  await page.goto("/cart");
  await expect(page.getByText(cartTotal).first()).toBeVisible();
  await page.getByRole("button", { name: /Proceed to Checkout/ }).click();
  await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout"
  );
  // The cart is emptied, here and on the server, just after the order is confirmed: wait for that before moving on
  const cartEmptied = page.waitForResponse(
    (r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON()?.items?.length === 0
  );
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  const body = await (await response).json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
  await cartEmptied;
  orders.push(body.order.id);
  return body.order;
}

const lines = (order) =>
  order.items.map((i) => ({ mm: i.sizeMm, kg: Number(i.weightKg), rate: Number(i.priceAtPurchase) })).sort((a, b) => a.mm - b.mm);

test.describe.configure({ mode: "serial" });

test("vendor sets a rate for each thickness, a bulk discount and delivery by weight", async ({ page }) => {
  const admin = await partnerToken(ADMIN);
  const categories = (await apiFetch("/api/v1/categories")).json;
  const steel =
    categories.find((c) => c.name === "Steel") ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Steel" } })).json;
  const created = await apiFetch("/api/v1/master-products", {
    method: "POST",
    token: admin,
    body: {
      name: NAME,
      brand: "E2E Steel",
      categoryId: steel.id,
      suggestedPrice: 64,
      customPacks: {
        sizeRates: {
          sellBy: "KG",
          barLengthM: 12,
          sizes: [
            { mm: 8, kgPerBar: 4.74, rate: 68 },
            { mm: 12, kgPerBar: 10.66, rate: 64 },
            { mm: 16, kgPerBar: 18.96, rate: 64 },
          ],
        },
      },
    },
  });
  expect(created.status).toBe(201);

  await signIn(page, VENDOR, /\/vendor\/dashboard/);
  await page.getByRole("button", { name: "Add product" }).first().click();
  const row = page.locator("[id^=catalog-product-row-]").filter({ hasText: NAME });
  await row.getByRole("button", { name: "Add", exact: true }).click();

  const form = page.getByTestId("tmt-rate-form");
  await expect(form.getByLabel("12 mm your rate")).toHaveValue("64"); // starts from the admin's suggestion
  await form.getByLabel("8 mm your rate").fill("67");
  await form.getByLabel("12 mm your rate").fill("62.5");
  await form.getByLabel("Sell 16 mm").uncheck();
  await form.getByLabel("Total stock in kg").fill("5000");
  await form.getByRole("button", { name: "Add discount step" }).click();
  await form.getByLabel("Step 1 weight in kg").fill("1000");
  await form.getByLabel("Step 1 discount percent").fill("2");
  await form.getByLabel("Delivery charge below the limit").fill("600");
  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(page.getByText(`${NAME} is sent for review.`)).toBeVisible();

  // Still there after a reload: it now comes from the server's sync, not from what this page remembers
  await page.evaluate(() => localStorage.removeItem("buildcity_admin_products"));
  await page.reload();
  await page.getByRole("button", { name: "Products", exact: true }).locator("visible=true").first().click();
  await expect(page.getByText("In review").locator("visible=true").first()).toBeVisible();
  await expect(page.getByText(NAME).locator("visible=true").first()).toBeVisible();
});

test("DR sees the rates and approves", async ({ page }) => {
  await signIn(page, DR, /\/dr\/dashboard/);
  await page.getByRole("button", { name: /^Listings/ }).locator("visible=true").first().click();
  await page.getByPlaceholder(/Search product, vendor/).fill(NAME);
  await expect(page.getByText("₹62.50").locator("visible=true").first()).toBeVisible();
  await expect(page.getByText(/₹600 under 1,000 kg, free from 1,000 kg/).locator("visible=true").first()).toBeVisible();
  const saved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/v1/vendor/listings/"));
  await page.getByRole("button", { name: "Approve", exact: true }).locator("visible=true").first().click();
  expect((await saved).ok()).toBeTruthy();
});

test.describe("customer", () => {
  test.use({ storageState: path.join(STATE_DIR, "customer.json") });

  test("700 kg in two thicknesses pays delivery; 1,000 kg is discounted and free", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    await page.goto("/categories?cat=Steel");
    const card = page.locator('a[href*="/product/"]').filter({ hasText: NAME }).first();
    await expect(card).toBeVisible();
    const productId = (await card.getAttribute("href")).split("/product/")[1].split(/[?#]/)[0];
    await page.goto(`/product/${productId}`);
    await expect(page.getByRole("group", { name: "Thickness" }).getByRole("radio")).toHaveCount(2); // 16 mm is switched off

    await addToCart(page, productId, 12, 400);
    await addToCart(page, productId, 8, 300);
    const small = await placeOrder(page, { cartTotal: "₹45,700" });
    expect(lines(small)).toEqual([{ mm: 8, kg: 300, rate: 67 }, { mm: 12, kg: 400, rate: 62.5 }]);
    expect([Number(small.deliveryFee), Number(small.totalAmount)]).toEqual([600, 45700]);

    await addToCart(page, productId, 12, 1000);
    const bulk = await placeOrder(page, { cartTotal: "₹61,250" });
    expect(lines(bulk)).toEqual([{ mm: 12, kg: 1000, rate: 61.25 }]);
    expect([Number(bulk.deliveryFee), Number(bulk.totalAmount)]).toEqual([0, 61250]);
  });
});

test("vendor sees the weight and thickness to load", async ({ page }) => {
  await signIn(page, VENDOR, /\/vendor\/dashboard/);
  const small = page.locator(`#vendor-order-${orders[0]}`);
  await expect(small).toContainText("400 kg");
  await expect(small).toContainText(`${NAME} (12 mm)`);
  await expect(small).toContainText("₹45,700");
  await expect(page.locator(`#vendor-order-${orders[1]}`)).toContainText("1,000 kg");
});

test.describe("minimum order", () => {
  const setMart = async (body) => {
    expect((await apiFetch("/api/v1/marts/tmt", { method: "PATCH", token: await partnerToken(ADMIN), body })).status).toBe(200);
  };

  test.afterAll(() => setMart({ isActive: false, minQty: 500 }));

  test("admin switches TMT Mart on", async ({ page }) => {
    await signIn(page, ADMIN, /\/admin/);
    await page.getByRole("button", { name: "Categories", exact: true }).locator("visible=true").first().click();
    const mart = page.getByRole("switch", { name: /TMT Mart/ });
    await expect(mart).not.toBeChecked();
    await expect(page.getByText("each shop's part of an order must reach 500 kg.")).toBeVisible(); // known before it is switched on
    const saved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/v1/marts/tmt"));
    await mart.click();
    expect((await saved).ok()).toBeTruthy();
    await expect(mart).toBeChecked();
    await expect(page.getByLabel("Minimum order")).toHaveValue("500");
  });

  test.describe("customer", () => {
    test.use({ storageState: path.join(STATE_DIR, "customer.json") });

    test("below 500 kg nothing can be ordered; mixing thicknesses reaches it", async ({ page }) => {
      await autoPickRegion(page, REGION_NAME);
      await page.goto("/categories?cat=Steel");
      const card = page.locator('a[href*="/product/"]').filter({ hasText: NAME }).first();
      const productId = (await card.getAttribute("href")).split("/product/")[1].split(/[?#]/)[0];

      await page.goto(`/product/${productId}`);
      const panel = page.getByTestId("tmt-buy-panel");
      await panel.getByLabel("quantity in kg", { exact: true }).fill("320");
      await expect(panel.getByRole("button", { name: "Buy Now" })).toBeDisabled();
      await panel.getByRole("button", { name: /Add 180 kg more to buy this alone/ }).click();

      // The minimum goes up while the customer is at checkout
      await panel.getByRole("button", { name: "Buy Now" }).click();
      const placeButton = page.getByRole("button", { name: "Place Order (Cash on Delivery)" });
      await expect(placeButton).toBeEnabled();
      await setMart({ minQty: 600 });
      await page.reload();
      await expect(page.getByTestId("tmt-minimum")).toContainText("Add 100 kg more");
      await expect(placeButton).toBeDisabled();
      await page.getByRole("button", { name: "Move to cart to add more" }).click();
      await expect(page).toHaveURL(/\/cart$/);
      await expect(page.getByTestId("tmt-minimum")).toContainText("You have 500 kg");
      await page.goBack();
      await expect(page).toHaveURL(/\/product\//); // not checkout, where it could be moved a second time
      await page.goto("/cart");
      await setMart({ minQty: 500 });

      // 320 kg of it, once the server has saved the cart
      const saved = page.waitForResponse(
        (r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && Number(r.request().postDataJSON()?.items?.[0]?.qty) === 320
      );
      const kg = page.getByLabel(`${NAME} (12 mm) quantity`, { exact: true });
      await kg.fill("320");
      await kg.press("Tab");
      await saved;
      await page.goto("/cart");
      await expect(page.getByTestId("tmt-minimum")).toContainText("Add 180 kg more");
      await expect(page.getByRole("button", { name: /Proceed to Checkout/ })).toHaveCount(0);
      await page.getByRole("button", { name: "Add 180 kg more TMT" }).click();
      await expect(page).toHaveURL(/\/mart\/tmt$/);

      await addToCart(page, productId, 8, 180);
      const order = await placeOrder(page, { cartTotal: "₹32,660" }); // 320 x 62.5 + 180 x 67 + 600
      expect(lines(order)).toEqual([{ mm: 8, kg: 180, rate: 67 }, { mm: 12, kg: 320, rate: 62.5 }]);
    });
  });
});
