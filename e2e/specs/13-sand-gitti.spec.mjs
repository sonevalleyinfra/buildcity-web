// Sand and gitti, sold loose by the CFT: vendor rates and minimum -> DR approval -> orders with the vendor's
// minimum and delivery charge. Amounts follow docs/rules.md section 7.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, customerToken, partnerToken, passwordFor } from "../api.mjs";
import { STATE_DIR, runId } from "../state.mjs";

const GITTI = `E2E Gitti ${runId()}`;
const SAND = `E2E Sand ${runId()}`;
const CATEGORY = "Sand & Gitti";
const orders = [];

async function signIn(page, account, home) {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(account.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(account));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(home);
}

async function productIdOf(page, name) {
  await page.goto(`/categories?cat=${encodeURIComponent(CATEGORY)}`);
  const card = page.locator('a[href*="/product/"]').filter({ hasText: name }).first();
  await expect(card).toBeVisible();
  return (await card.getAttribute("href")).split("/product/")[1].split(/[?#]/)[0];
}

async function addGitti(page, productId, mm, cft) {
  await page.goto(`/product/${productId}`);
  const panel = page.getByTestId("loose-buy-panel");
  await panel.getByRole("radio", { name: new RegExp(`^${mm} mm`) }).click();
  await panel.getByLabel("quantity in CFT", { exact: true }).fill(String(cft));
  await panel.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(panel.getByRole("button", { name: /Added/ })).toBeVisible();
}

// Checkout -> placed order, as the server saved it
async function placeOrder(page, { fromCart = true } = {}) {
  await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout"
  );
  const cartEmptied = fromCart
    ? page.waitForResponse(
        (r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON()?.items?.length === 0
      )
    : null;
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  const body = await (await response).json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
  await cartEmptied;
  orders.push(body.order.id);
  return body.order;
}

const lines = (order) =>
  order.items.map((i) => ({ mm: i.sizeMm, cft: i.quantity, rate: Number(i.priceAtPurchase), unit: i.sellUnit })).sort((a, b) => a.mm - b.mm);

// The "Add product" sheet stays open on its list after each submit
async function submitListing(page, name, fill) {
  const row = page.locator("[id^=catalog-product-row-]").filter({ hasText: name });
  await row.getByRole("button", { name: "Add", exact: true }).click();
  const form = page.getByTestId("loose-rate-form");
  await fill(form);
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByText(`${name} will go live once`)).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
}

test.describe.configure({ mode: "serial" });

test("vendor sets rates per size, a minimum order and delivery by CFT", async ({ page }) => {
  const admin = await partnerToken(ADMIN);
  const categories = (await apiFetch("/api/v1/categories")).json;
  const category =
    categories.find((c) => c.name === CATEGORY) ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: CATEGORY } })).json;
  const master = (name, sizes) =>
    apiFetch("/api/v1/master-products", {
      method: "POST",
      token: admin,
      body: { name, brand: "E2E Quarry", categoryId: category.id, unit: "CFT", suggestedPrice: sizes[0].rate, customPacks: { sizeRates: { sellBy: "CFT", minQty: 50, sizes } } },
    });
  expect((await master(GITTI, [{ mm: 10, rate: 60 }, { mm: 20, rate: 55 }, { mm: 40, rate: 50 }])).status).toBe(201);
  expect((await master(SAND, [{ mm: 1, rate: 48 }])).status).toBe(201);

  await signIn(page, VENDOR, /\/vendor\/dashboard/);
  await page.getByRole("button", { name: "Add product" }).first().click();
  await submitListing(page, GITTI, async (form) => {
    await expect(form.getByLabel("20 mm your rate")).toHaveValue("55"); // starts from the admin's suggestion
    await form.getByLabel("20 mm your rate").fill("52");
    await form.getByLabel("Sell 40 mm").uncheck();
    await form.getByLabel("Delivery limit in CFT").fill("200");
    await form.getByLabel("Delivery charge below the limit").fill("500");
    // The admin's lowest minimum is 50 CFT
    await form.getByLabel("Minimum order in CFT").fill("20");
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByText(/from 50 to 10,000 CFT/)).toBeVisible();
    await page.getByRole("button", { name: "Understood", exact: true }).click();
    await form.getByLabel("Minimum order in CFT").fill("100");
  });

  await submitListing(page, SAND, async (form) => {
    await expect(form.getByLabel("Your rate per CFT")).toHaveValue("48");
    await form.getByLabel("Your rate per CFT").fill("45");
    await form.getByRole("button", { name: "Add discount step" }).click();
    await form.getByLabel("Step 1 quantity in CFT").fill("400");
    await form.getByLabel("Step 1 discount percent").fill("2");
    await form.getByLabel("Delivery limit in CFT").fill("200");
    await form.getByLabel("Delivery charge below the limit").fill("500");
  });
});

test("DR sees the rates and minimum, and approves both", async ({ page }) => {
  await signIn(page, DR, /\/dr\/dashboard/);
  await page.getByRole("button", { name: /Approvals/ }).first().click();
  for (const [name, terms] of [[GITTI, /Minimum 100 CFT\. Delivery: ₹500 under 200 CFT, free from 200 CFT/], [SAND, /Bulk: 400 CFT\+ 2% off/]]) {
    await page.getByPlaceholder(/Search product, vendor/).fill(name);
    await expect(page.getByText(terms).locator("visible=true").first()).toBeVisible();
    await expect(page.getByText("Supplied to order").locator("visible=true").first()).toBeVisible();
    const saved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/v1/vendor/listings/"));
    await page.getByRole("button", { name: "Approve", exact: true }).locator("visible=true").first().click();
    expect((await saved).ok()).toBeTruthy();
  }
});

test.describe("customer", () => {
  test.use({ storageState: path.join(STATE_DIR, "customer.json") });

  // Earlier specs may leave TMT in the saved cart; these totals are for sand and gitti alone
  test.beforeAll(async () => {
    expect((await apiFetch("/api/v1/cart", { method: "PUT", token: customerToken(), body: { items: [] } })).status).toBe(200);
  });

  test("two gitti sizes reach the minimum together and pay the vendor's delivery", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    const productId = await productIdOf(page, GITTI);
    await page.goto(`/product/${productId}`);
    const panel = page.getByTestId("loose-buy-panel");
    await expect(panel.getByRole("radio")).toHaveCount(2); // 40 mm is switched off
    await expect(page.getByTestId("tmt-buy-panel")).toHaveCount(0);

    // 60 CFT alone is below the vendor's 100 CFT
    await panel.getByLabel("quantity in CFT", { exact: true }).fill("60");
    await expect(panel.getByRole("button", { name: "Buy Now" })).toBeDisabled();
    await addGitti(page, productId, 20, 60);
    await page.goto("/cart");
    await expect(page.getByTestId("loose-minimum")).toContainText("Add 40 CFT more");
    await expect(page.getByRole("button", { name: /Proceed to Checkout/ })).toHaveCount(0);

    await addGitti(page, productId, 10, 40);
    await page.goto("/cart");
    await expect(page.getByTestId("loose-minimum")).toHaveCount(0);
    await expect(page.getByTestId("tmt-delivery")).toContainText("Sand and gitti delivery ₹500");
    await expect(page.getByText("₹6,020").first()).toBeVisible(); // 60 x 52 + 40 x 60 + 500
    await page.getByRole("button", { name: /Proceed to Checkout/ }).click();
    const order = await placeOrder(page);
    expect(lines(order)).toEqual([{ mm: 10, cft: 40, rate: 60, unit: "CFT" }, { mm: 20, cft: 60, rate: 52, unit: "CFT" }]);
    expect([Number(order.deliveryFee), Number(order.totalAmount)]).toEqual([500, 6020]);
  });

  test("one tap in the cart raises a short order to the minimum", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    const productId = await productIdOf(page, GITTI);
    await addGitti(page, productId, 20, 70);
    await page.goto("/cart");
    await page.getByRole("button", { name: "Add 30 CFT to reach the minimum" }).click();
    await expect(page.getByLabel(`${GITTI} (20 mm) quantity`, { exact: true })).toHaveValue("100");
    await expect(page.getByText("₹5,700").first()).toBeVisible(); // 100 x 52 + 500
    await page.getByRole("button", { name: /Proceed to Checkout/ }).click();
    const order = await placeOrder(page);
    expect(lines(order)).toEqual([{ mm: 20, cft: 100, rate: 52, unit: "CFT" }]);
  });

  test("a dumper of sand gets the bulk discount and free delivery", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    await page.goto(`/categories?cat=${encodeURIComponent(CATEGORY)}`);
    await expect(page.getByRole("link", { name: `Choose a quantity of ${SAND}` }).first()).toBeVisible();
    const productId = await productIdOf(page, SAND);
    await page.goto(`/product/${productId}`);
    const panel = page.getByTestId("loose-buy-panel");
    await expect(panel.getByRole("radio")).toHaveCount(0); // one rate: no size to choose
    await expect(panel).toContainText("₹4,500 for a tractor trolley");
    await panel.getByRole("button", { name: /^Dumper/ }).click();
    await expect(panel.getByTestId("loose-cost")).toContainText("2% bulk discount included");
    await expect(panel.getByTestId("loose-cost")).toContainText("₹17,640"); // 400 x 44.10, delivery free
    await panel.getByRole("button", { name: "Buy Now" }).click();
    const order = await placeOrder(page, { fromCart: false });
    expect(lines(order)).toEqual([{ mm: 1, cft: 400, rate: 44.1, unit: "CFT" }]);
    expect(order.items[0].productName).toBe(SAND); // no size in the name
    expect([Number(order.deliveryFee), Number(order.totalAmount)]).toEqual([0, 17640]);
  });
});

test("vendor sees the CFT to load", async ({ page }) => {
  await signIn(page, VENDOR, /\/vendor\/dashboard/);
  const first = page.locator(`#vendor-order-${orders[0]}`);
  await expect(first).toContainText("60 CFT");
  await expect(first).toContainText(`${GITTI} (20 mm)`);
  await expect(first).toContainText("₹6,020");
  const sand = page.locator(`#vendor-order-${orders[2]}`);
  await expect(sand).toContainText("400 CFT");
  await expect(sand).not.toContainText("1 mm");
});
