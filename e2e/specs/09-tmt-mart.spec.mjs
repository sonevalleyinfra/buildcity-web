// TMT Mart: from the landing page to one order with two brands (docs/rules.md 6.7).
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, partnerToken } from "../api.mjs";
import { PRODUCT_NAME, STATE_DIR, runId } from "../state.mjs";

const ALPHA = `E2E Alpha ${runId()}`; // by the kg
const BETA = `E2E Beta ${runId()}`; // by the bar
let admin;
let alpha;

const setMart = async (isActive) => {
  expect((await apiFetch("/api/v1/marts/tmt", { method: "PATCH", token: admin, body: { isActive, minQty: 500 } })).status).toBe(200);
};

test.describe.configure({ mode: "serial" });
test.use({ storageState: path.join(STATE_DIR, "customer.json") });

test.beforeAll(async () => {
  admin = await partnerToken(ADMIN);
  const { vendorId } = (await apiFetch("/api/v1/public-catalog")).json.listings.find((l) => l.name === PRODUCT_NAME);
  const steel =
    (await apiFetch("/api/v1/categories")).json.find((c) => c.name === "Steel") ||
    (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Steel" } })).json;
  const addBrand = async (name, sellBy, grade, rates) => {
    const sizes = Object.entries(rates).map(([mm, rate]) => ({ mm: Number(mm), kgPerBar: { 8: 4.74, 12: 10.66 }[mm], rate, mrp: rate }));
    const master = await apiFetch("/api/v1/master-products", {
      method: "POST", token: admin,
      body: { name, brand: name, grade, categoryId: steel.id, suggestedPrice: 60, customPacks: { sizeRates: { sellBy, sizes } } },
    });
    const listing = await apiFetch("/api/v1/vendor/listings", {
      method: "POST", token: admin,
      body: { masterProductId: master.json.id, vendorId, price: 60, stockQty: 5000, customPacks: { sizeRates: { sizes, slabs: [], delivery: { limitKg: 1000, below: 600, above: 0 } } } },
    });
    expect(listing.status, JSON.stringify(listing.json)).toBe(201);
    const approved = await apiFetch(`/api/v1/vendor/listings/${listing.json.id}/status`, { method: "PATCH", token: admin, body: { approvalStatus: "APPROVED" } });
    expect(approved.status).toBe(200);
    return listing.json.id;
  };
  alpha = await addBrand(ALPHA, "KG", "Fe 550D (High Ductility)", { 8: 66, 12: 60 });
  await addBrand(BETA, "PIECE", "Fe 500", { 12: 650 });
});

test.afterAll(() => setMart(false));

test("nothing points to the mart while it is off", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/categories?cat=Steel");
  await expect(page.locator('a[href*="/product/"]').filter({ hasText: ALPHA }).first()).toBeVisible();
  await expect(page.getByTestId("mart-card")).toHaveCount(0);
  await page.locator('a[href*="/product/"]').filter({ hasText: ALPHA }).first().click();
  await expect(page.getByRole("heading", { name: ALPHA })).toBeVisible();
  await expect(page.getByRole("link", { name: "Compare all TMT brands" })).toHaveCount(0);
  await page.goto("/mart/tmt");
  await expect(page.getByRole("heading", { name: "TMT Mart isn't open yet" })).toBeVisible();
});

test("on a phone: two brands fill one load and become one order", async ({ page }) => {
  await setMart(true);
  await page.setViewportSize({ width: 360, height: 780 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/");
  await page.getByTestId("mart-card").click();
  await expect(page).toHaveURL(/\/mart\/tmt$/);

  const row = (name) => page.locator("li[data-testid=mart-brand]").filter({ hasText: name });
  const load = page.getByTestId("mart-load-bar");
  await expect(load).toContainText("Orders start at 500 kg");

  // 12 mm is chosen at first. The bar brand is shown per kg: 650 / 10.66
  await expect(row(ALPHA)).toContainText("₹30,000 for 500 kg");
  await expect(row(BETA)).toContainText("₹60.98 / kg");
  await expect(row(BETA)).toContainText("₹488 more than the lowest");

  // Beta has no 8 mm and isn't Fe 550D
  const thickness = page.getByRole("group", { name: "Thickness" });
  const grade = page.getByRole("group", { name: "Grade" });
  await thickness.getByText("8 mm", { exact: true }).click();
  await expect(row(ALPHA)).toContainText("₹66");
  await expect(row(BETA)).toHaveCount(0);
  await thickness.getByText("12 mm", { exact: true }).click();
  await grade.getByText("Fe 500", { exact: true }).click();
  await expect(row(BETA)).toBeVisible();
  await expect(row(ALPHA)).toHaveCount(0);
  await grade.getByText("All", { exact: true }).click();

  await row(ALPHA).getByRole("button", { name: /^Add 100 kg/ }).click();
  await row(ALPHA).getByLabel(`${ALPHA} (12 mm) quantity`, { exact: true }).fill("200");
  await expect(load).toContainText("Add 300 kg more to place the order");
  await expect(load.getByRole("link", { name: "Review order" })).toHaveCount(0);

  await row(BETA).getByRole("button", { name: /^Add 10 bars/ }).click();
  await row(BETA).getByLabel(`${BETA} (12 mm) quantity`, { exact: true }).fill("30");
  await expect(load).toContainText("519.80 kg, ₹32,100"); // 200 x 60 + 30 x 650 + 600
  await expect(load).toContainText("Add 480.20 kg more for free delivery");

  await load.getByRole("button", { name: /Show your load/ }).click();
  await expect(load.getByTestId("mart-line")).toHaveCount(2);

  await load.getByRole("link", { name: "Review order" }).click();
  await expect(page).toHaveURL(/\/cart$/);
  await page.getByRole("button", { name: "Checkout", exact: true }).click();
  await expect(page.locator('input[name="address"]:checked')).toHaveCount(1);
  const response = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
  const cartEmptied = page.waitForResponse(
    (r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON()?.items?.length === 0
  );
  await page.getByRole("button", { name: "Place Order (Cash on Delivery)" }).click();
  const body = await (await response).json();
  expect(body.success, JSON.stringify(body)).toBe(true);
  expect(body.orders).toHaveLength(1);
  expect(body.order.items.map((i) => [Number(i.quantity), Number(i.weightKg)]).sort((a, b) => a[0] - b[0])).toEqual([[30, 319.8], [200, 200]]);
  expect([Number(body.order.deliveryFee), Number(body.order.totalAmount)]).toEqual([600, 32100]);
  await cartEmptied;
});

test("on a computer: a click on a rate adds it to the load beside the board", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/mart/tmt");
  const panel = page.getByTestId("mart-load-panel");
  await page.getByRole("button", { name: new RegExp(`^Add 100 kg of ${ALPHA}, 8 mm, at ₹66 per kg`) }).click();
  await expect(panel).toContainText("100 kg");
  await expect(panel).toContainText("Add 400 kg more to place the order");
  await panel.getByLabel(`${ALPHA} (8 mm) quantity in load`, { exact: true }).fill("500");
  await expect(panel).toContainText("₹33,600"); // 500 x 66 + 600
  await expect(panel.getByRole("link", { name: "Review order" })).toBeVisible();

  const cartEmptied = page.waitForResponse(
    (r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON()?.items?.length === 0
  );
  await panel.getByRole("button", { name: /^Remove/ }).click();
  await expect(panel).toContainText("Orders start at 500 kg");
  await cartEmptied;

  await page.getByRole("link", { name: ALPHA }).first().click();
  await page.getByRole("link", { name: "Compare all TMT brands" }).click();
  await expect(page).toHaveURL(/\/mart\/tmt$/);
});

test("brands compared side by side, and the same load moved to another brand and back", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/mart/tmt");
  await page.getByRole("button", { name: "Compare brands" }).click();
  const sheet = page.getByRole("dialog", { name: "Compare brands" });
  await sheet.getByLabel("Brand 1").selectOption({ label: ALPHA });
  await sheet.getByLabel("Brand 2").selectOption({ label: BETA });
  await expect(sheet.getByRole("row", { name: /^Grade/ })).toContainText("Fe 550DFe 500");
  await expect(sheet.getByRole("row", { name: /^8 mm/ }).first()).toContainText("₹66Not sold");
  await expect(sheet.getByRole("row", { name: /^12 mm/ }).first()).toContainText("₹60Lowest rate₹60.98₹650 a bar");
  await expect(sheet.getByRole("row", { name: /^Delivery/ })).toContainText("₹600 below 1,000 kg, then free");
  await sheet.getByRole("button", { name: "Add a third brand" }).click();
  await expect(sheet.getByLabel("Brand 3")).toBeVisible();

  // It survives a refresh, and the phone's Back button closes the sheet, not the Mart
  await page.reload();
  await expect(sheet.getByLabel("Brand 3")).toBeAttached();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/mart\/tmt$/);

  await page.getByRole("button", { name: "Compare brands" }).click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/mart\/tmt$/);

  const load = page.getByTestId("mart-load-bar");
  const row = page.locator("li[data-testid=mart-brand]").filter({ hasText: ALPHA });
  await row.getByRole("button", { name: /^Add 100 kg/ }).click();
  await row.getByLabel(`${ALPHA} (12 mm) quantity`, { exact: true }).fill("500");
  await expect(load).toContainText("500 kg, ₹30,600");
  const others = page.getByTestId("mart-other-brands");
  await expect(others.getByRole("listitem").filter({ hasText: BETA })).toContainText("₹31,150 for 501.02 kg, ₹550 more"); // 47 x 650 + 600
  await expect(others.getByRole("listitem").filter({ hasText: BETA })).toContainText("Fe 500, not the grade in your load");
  await others.getByRole("button", { name: `Switch my load to ${BETA}` }).click();
  await expect(load).toContainText("501.02 kg, ₹31,150");
  await others.getByRole("button", { name: "Undo" }).click();
  await expect(load).toContainText("500 kg, ₹30,600");

  const guide = page.getByTestId("tmt-guide");
  await guide.getByLabel("Bars, about").fill("94");
  await expect(guide.getByLabel("Weight in kg")).toHaveValue("1002.04");

  const cartEmptied = page.waitForResponse(
    (r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON()?.items?.length === 0
  );
  await row.getByRole("button", { name: /^Remove/ }).click();
  await expect(others).toHaveCount(0);
  await cartEmptied;
});

test("a load that can't be ordered any more says why, and how to go on", async ({ page }) => {
  const setStock = async (stockQty) => {
    expect((await apiFetch(`/api/v1/vendor/listings/${alpha}`, { method: "PATCH", token: admin, body: { stockQty } })).status).toBe(200);
  };
  await page.setViewportSize({ width: 360, height: 780 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/mart/tmt");
  const row = page.locator("li[data-testid=mart-brand]").filter({ hasText: ALPHA });
  const load = page.getByTestId("mart-load-bar");
  const review = load.getByRole("link", { name: "Review order" });
  await row.getByRole("button", { name: /^Add 100 kg/ }).click();
  await row.getByLabel(`${ALPHA} (12 mm) quantity`, { exact: true }).fill("700");
  await expect(review).toBeVisible();

  // The shop sells most of it to someone else
  await setStock(600);
  await page.reload();
  await load.getByRole("button", { name: "Check load" }).click();
  await expect(load.getByTestId("mart-line")).toContainText("Only 600 kg in stock");
  await expect(review).toHaveCount(0);
  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON()?.items?.[0]?.qty === 600);
  await load.getByLabel(`${ALPHA} (12 mm) quantity in load`, { exact: true }).fill("600");
  await expect(review).toBeVisible();
  await saved;
  await setStock(5000);

  // The same cart, filled while another district was chosen
  const moved = (items) => items.map((i) => ({ ...i, addedRegionId: "elsewhere", addedRegionName: "Jaunpur" }));
  await page.route(
    (url) => url.pathname === "/api/v1/cart",
    async (route) => {
      if (route.request().method() !== "GET") return route.fulfill({ json: { success: true } });
      const response = await route.fetch();
      const json = await response.json();
      return route.fulfill({ response, json: { ...json, cartItems: moved(json.cartItems) } });
    }
  );
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("buildcity_cart_")).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await expect(load).toContainText(`Your cart has Jaunpur rates. Open it to change them to ${REGION_NAME} rates.`);
  await expect(review).toHaveCount(0);
  await load.getByRole("link", { name: "Open cart" }).click();
  await expect(page.getByRole("button", { name: `Update prices for ${REGION_NAME}` })).toBeVisible();
});
