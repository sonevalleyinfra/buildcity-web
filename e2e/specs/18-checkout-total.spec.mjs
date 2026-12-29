// The customer pays exactly the total on the checkout page (issues #144 and #195):
// two shops each charge their own delivery, and a price raised after adding to the cart is shown before ordering.
import path from "node:path";
import { randomUUID } from "node:crypto";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, customerToken, partnerToken } from "../api.mjs";
import { STATE_DIR, runId } from "../state.mjs";

const ONE = `E2E Shop One Sealant ${runId()}`;
const TWO = `E2E Shop Two Sealant ${runId()}`;
let admin;
let first;

test.use({ storageState: path.join(STATE_DIR, "customer.json") });

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
  const categories = (await apiFetch("/api/v1/categories")).json;
  const category = categories[0];
  const list = async (name, price) => {
    const phone = `8${String(Date.now()).slice(-6)}${String(price).slice(0, 3)}`;
    const shop = await apiFetch("/api/v1/vendors", { method: "POST", token: admin, body: { shopName: `${name} Shop`, ownerName: "E2E Owner", phone, password: `E2e-${randomUUID()}`, regionName: REGION_NAME } });
    expect(shop.ok, JSON.stringify(shop.json)).toBeTruthy();
    const vendorId = shop.json.vendor?.id || shop.json.id;
    const master = (await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name, categoryId: category.id, unit: "Piece", suggestedPrice: price } })).json;
    const listing = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.id, vendorId, price, mrp: price, stockQty: 100 } });
    expect(listing.status, JSON.stringify(listing.json)).toBe(201);
    return listing.json;
  };
  first = await list(ONE, 300);
  await list(TWO, 250);
});

// A test that stopped halfway must not hand its cart to the next one
test.beforeEach(async () => {
  expect((await apiFetch("/api/v1/cart", { method: "PUT", token: customerToken(), body: { items: [] } })).status).toBe(200);
});

const isCatalogue = (url) => new URL(url).pathname === "/api/v1/public-catalog";
/** The page reloads the catalogue whenever it gets the focus. Held back, it can't know a new price before it tries to order. */
const holdCatalogue = async (page) => {
  let release;
  const released = new Promise((resolve) => { release = resolve; });
  await page.route((url) => isCatalogue(url.href), async (route) => {
    await released;
    await route.continue().catch(() => {}); // the page may have given up on it
  });
  return release;
};

const addToCart = async (page, name) => {
  await page.goto(`/search?q=${encodeURIComponent(name)}`);
  await page.getByRole("link").filter({ hasText: name }).first().click();
  await expect(page).toHaveURL(/\/product\//);
  await expect(page.getByRole("heading", { name, exact: true, level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
  await expect(page.getByRole("button", { name: /Added to Cart/ })).toBeVisible();
};

test("two shops and a raised price: the total shown is the cash the shops collect", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await addToCart(page, ONE);
  await addToCart(page, TWO);
  await page.goto("/cart");
  await expect(page.getByText("for each of 2 shops")).toBeVisible();

  // The first shop raises its price while the product is in the cart
  const raised = await apiFetch(`/api/v1/vendor/listings/${first.id}`, { method: "PATCH", token: admin, body: { price: 340, mrp: 340 } });
  expect(raised.status).toBe(200);
  await page.reload();
  const { regions } = (await apiFetch("/api/v1/public-catalog")).json;
  const fee = Number(regions.find((r) => r.name === REGION_NAME).baseDeliveryCharge);
  const total = 340 + 250 + 2 * fee;
  await expect(page.getByText(`₹${total}`).first()).toBeVisible();

  await page.getByRole("button", { name: /Proceed to Checkout/ }).click();
  await expect(page.getByText(`₹${total}`).first()).toBeVisible();
  const placed = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  const { orders } = await (await placed).json();
  expect(orders).toHaveLength(2);
  expect(orders.reduce((sum, o) => sum + Number(o.totalAmount), 0)).toBe(total);
  // The page empties the saved cart a moment later; leaving before that would hand these items to the next test
  await expect.poll(async () => (await apiFetch("/api/v1/cart", { token: customerToken() })).json?.cartItems?.length).toBe(0);
  await expect(page.getByText("Order placed", { exact: true })).toBeVisible(); // the cart is emptied by now
});

test("a price raised while checkout is open: the order is refused, then goes through at the new total", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await addToCart(page, TWO);
  await addToCart(page, ONE);
  const catalogue = page.waitForResponse((r) => isCatalogue(r.url()));
  await page.goto("/checkout");
  await (await catalogue).finished();
  await expect(page.getByRole("button", { name: "Place Order (Cash on Delivery)" })).toBeEnabled();
  const release = await holdCatalogue(page);
  await apiFetch(`/api/v1/vendor/listings/${first.id}`, { method: "PATCH", token: admin, body: { price: 360, mrp: 360 } });

  const answer = () => page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
  let response = answer();
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  expect((await response).status()).toBe(409);
  release();
  await expect(page.getByText(/Prices have changed/)).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();
  await expect(page.getByText("₹360").first()).toBeVisible();
  response = answer();
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  expect((await response).status()).toBe(201);
  await expect(page.getByText("Order placed", { exact: true })).toBeVisible();
});

test("a coupon and the delivery fee change while checkout is open: the next try shows and charges the new total", async ({ page }) => {
  const code = `E2E${Date.now().toString(36)}`.toUpperCase();
  const made = await apiFetch("/api/v1/coupons", { method: "POST", token: admin, body: { code, discountAmount: 100, minOrder: 0 } });
  expect(made.status, JSON.stringify(made.json)).toBe(201);
  const region = (await apiFetch("/api/v1/public-catalog")).json.regions.find((r) => r.name === REGION_NAME);
  const fee = Number(region.baseDeliveryCharge);
  const setFee = (baseDeliveryCharge) => apiFetch(`/api/v1/regions/${region.id}`, { method: "PATCH", token: admin, body: { baseDeliveryCharge } });
  try {
    await autoPickRegion(page, REGION_NAME);
    await addToCart(page, TWO);
    await page.goto("/cart");
    await page.getByPlaceholder(/coupon/i).fill(code);
    await page.getByPlaceholder(/coupon/i).press("Enter");
    await expect(page.getByText(`${code} applied`)).toBeVisible();
    await page.getByRole("button", { name: /Proceed to Checkout/ }).click();
    await expect(page.getByText(`₹${250 - 100 + fee}`).first()).toBeVisible();
    const release = await holdCatalogue(page);

    expect((await apiFetch(`/api/v1/coupons/${made.json.id}`, { method: "PATCH", token: admin, body: { discountAmount: 50 } })).ok).toBe(true);
    expect((await setFee(fee + 11)).ok).toBe(true);
    const answer = () => page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
    let response = answer();
    await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
    expect((await response).status()).toBe(409);
    release();
    await page.getByRole("button", { name: "OK" }).click();
    const total = 250 - 50 + fee + 11;
    await expect(page.getByText(`₹${total}`).first()).toBeVisible();
    response = answer();
    await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
    const placed = await response;
    expect(placed.status()).toBe(201);
    expect(Number((await placed.json()).order.totalAmount)).toBe(total);
    await expect.poll(async () => (await apiFetch("/api/v1/cart", { token: customerToken() })).json?.cartItems?.length).toBe(0);
  } finally {
    await setFee(fee);
    await apiFetch(`/api/v1/coupons/${made.json.id}`, { method: "DELETE", token: admin });
  }
});
