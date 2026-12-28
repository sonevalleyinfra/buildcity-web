// The customer's order page (opening it straight from a link, cancelling, a checkout whose answer got lost), and how
// the shop, the DR and the admin hear about orders.
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, customerToken, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, STATE_DIR } from "../state.mjs";

const PHONE = { width: 360, height: 740 };
const customerSession = path.join(STATE_DIR, "customer.json");
const shownNumber = (order) => {
  expect(order.orderNumber).toMatch(/^\d{6}-\d{4}$/);
  return `#${order.orderNumber}`;
};
let product;
let region;

test.beforeAll(async () => {
  const catalog = (await apiFetch("/api/v1/public-catalog")).json;
  product = catalog.listings.find((l) => l.name === PRODUCT_NAME);
  region = catalog.regions.find((r) => r.name === REGION_NAME);
  expect(product, "the seeded product is live").toBeTruthy();
});

async function placeOrder() {
  const res = await apiFetch("/api/v1/orders/checkout", {
    method: "POST",
    token: customerToken(),
    body: { items: [{ id: product.id, name: PRODUCT_NAME, quantity: 1 }], regionId: region.id, address: { fullName: "Playwright Customer", street: "20 Test Road", pincode: "221005" } },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json.order;
}
const statusOf = async (id) => (await apiFetch(`/api/v1/orders/${id}`, { token: customerToken() })).json?.status;
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

async function signInPartner(page, account) {
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/vendor/login");
  await page.getByPlaceholder("10-digit number").fill(account.phone);
  await page.getByPlaceholder("Enter password").fill(passwordFor(account));
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("customer", () => {
  test.use({ storageState: customerSession, viewport: PHONE });

  test("orders that can't be loaded are never shown as no orders", async ({ page }) => {
    await placeOrder();
    await autoPickRegion(page, REGION_NAME);
    let down = true;
    await page.route(/\/api\/v1\/orders\/me/, (route) => (down ? route.fulfill({ status: 503, json: { error: "down" } }) : route.fallback()));
    await page.goto("/orders");
    await expect(page.getByText("Your orders couldn't be loaded")).toBeVisible();
    await expect(page.getByText("No orders yet")).toHaveCount(0);
    await noSideScroll(page);
    down = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText(PRODUCT_NAME).first()).toBeVisible();
  });

  test("an address typed in again after deleting it is still there after a refresh", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    const street = `Plot 77 Re-added Lane ${Date.now()}`;
    const answer = (method) => page.waitForResponse((r) => r.request().method() === method && r.url().includes("/api/v1/addresses"));
    const row = page.getByRole("listitem").filter({ hasText: street });
    const add = async () => {
      await page.getByRole("button", { name: "Add new address" }).click();
      await page.locator('[name="line"]').fill(street);
      await page.locator('[name="pincode"]').fill("221001");
      const saved = answer("POST");
      await page.getByRole("button", { name: "Save address" }).click();
      expect((await saved).ok()).toBe(true);
      await expect(row).toBeVisible();
    };
    await page.goto("/addresses");
    await add();
    await row.getByRole("button", { name: "Delete address" }).click();
    const deleted = answer("DELETE");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    expect((await deleted).ok()).toBe(true);
    await expect(row).toHaveCount(0);
    await add();
    await page.reload();
    await expect(row).toBeVisible();
  });

  test("an order link opens that order, also after a refresh and when it is not in the loaded list", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    const order = await placeOrder();
    // An old order: the list the app loads does not have it
    await page.route(/\/api\/v1\/orders\/me/, (route) => route.fulfill({ json: { orders: [], hasMore: false, nextCursor: null } }));
    await page.route(`**/api/v1/orders/${order.id}`, async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });

    await page.goto(`/orders/${order.id}`);
    await expect(page.getByRole("status", { name: "Loading order" })).toBeVisible();
    await expect(page.getByText(PRODUCT_NAME)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/orders/${order.id}$`));
    await expect(page.getByText(shownNumber(order)).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "What you ordered" })).toContainText("From E2E Test Store");
    for (const phone of ["+919956886527", "+916291782061"]) await expect(page.locator(`a[href="tel:${phone}"]`)).toBeVisible();
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/91\d{10}\?text=/);
    await noSideScroll(page);

    await page.reload();
    await expect(page.getByText(PRODUCT_NAME)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/orders/${order.id}$`));

    // Without a connection the page says so; an order that does not exist goes to the list
    await page.route("**/api/v1/orders/no-connection", (route) => route.abort());
    await page.goto("/orders/no-connection");
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await page.goto("/orders/does-not-exist");
    await expect(page).toHaveURL(/\/orders$/);
  });

  test("the customer cancels a pending order after a question; once it is out for delivery they can't", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    const order = await placeOrder();
    await page.goto(`/orders/${order.id}`);
    const cancel = page.getByRole("button", { name: "Cancel order", exact: true });
    await cancel.click();
    const question = page.getByRole("alertdialog");
    await expect(question).toContainText("can't be undone");
    await question.getByRole("button", { name: "Keep order" }).click();
    expect(await statusOf(order.id)).toBe("PENDING");

    await cancel.click();
    await question.getByRole("button", { name: "Cancel order" }).click();
    await expect(page.getByText("This order was cancelled")).toBeVisible();
    await expect(cancel).toHaveCount(0);
    expect(await statusOf(order.id)).toBe("CANCELLED");
    await noSideScroll(page);

    // The shop sends the next one out while its page is open: the page follows the notification
    const second = await placeOrder();
    await page.goto(`/orders/${second.id}`);
    await expect(cancel).toBeVisible();
    const vendor = await partnerToken(VENDOR);
    const sent = await apiFetch(`/api/v1/orders/${second.id}/status`, { method: "PATCH", token: vendor, body: { status: "OUT_FOR_DELIVERY" } });
    expect(sent.status).toBe(200);
    await expect(page.getByText("Order update")).toBeVisible({ timeout: 30_000 });
    await expect(cancel).toHaveCount(0);
    await expect(page.locator("[aria-current=step]")).toHaveText(/Out for delivery/);
  });

  test("the answer to a checkout gets lost: ordering again shows the order already placed", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    await page.goto(`/search?q=${encodeURIComponent(PRODUCT_NAME)}`);
    await page.getByRole("link").filter({ hasText: PRODUCT_NAME }).first().click();
    await page.getByRole("button", { name: "Add to Cart", exact: true }).click();
    await expect(page.getByRole("button", { name: /Added to Cart/ })).toBeVisible();
    await page.goto("/checkout");

    let placed;
    await page.route("**/api/v1/orders/checkout", async (route) => {
      placed = await (await route.fetch()).json();
      await route.abort();
    }, { times: 1 });
    const place = page.getByRole("button", { name: "Place Order (Cash on Delivery)" });
    await place.click();
    await expect(page.getByText(/it will not be placed twice/)).toBeVisible();
    await page.getByRole("button", { name: "OK" }).click();

    const answer = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/v1/orders/checkout");
    await place.click();
    const again = await (await answer).json();
    expect(again.order.id).toBe(placed.order.id);
    await expect.poll(async () => (await apiFetch("/api/v1/cart", { token: customerToken() })).json?.cartItems?.length).toBe(0);
  });
});

test.describe("shop", () => {
  test.use({ viewport: PHONE, userAgent: "Mozilla/5.0 (Linux; Android 14; E2E) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36 BuildCityPartner/1.0" });

  test("a dashboard in a background tab still notices a new order and a cancelled one", async ({ page }) => {
    await page.clock.install();
    await signInPartner(page, VENDOR);
    await expect(page).toHaveURL(/\/vendor\/dashboard/);
    await expect(page.locator("[id^=vendor-order-]").first()).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => window.testVisibility });
      window.testVisibility = "hidden";
    });

    const order = await placeOrder();
    await page.clock.runFor(61_000);
    await expect(page).toHaveTitle("(1) New order");
    await page.evaluate(() => {
      window.testVisibility = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page).not.toHaveTitle(/New order/);
    const card = page.locator(`#vendor-order-${order.id}`);
    await expect(card).toContainText(shownNumber(order));
    await noSideScroll(page);

    expect((await apiFetch(`/api/v1/orders/${order.id}/cancel`, { method: "POST", token: customerToken() })).status).toBe(200);
    await page.clock.runFor(61_000);
    await expect(page.getByRole("alertdialog")).toContainText(`Please don't deliver ${shownNumber(order)}`);
  });
});

test.describe("orders the app saved before they had a number", () => {
  test.use({ storageState: path.join(STATE_DIR, "customer.json") });

  test("show the number after the next load", async ({ page }) => {
    await autoPickRegion(page, REGION_NAME);
    const order = await placeOrder();
    await page.goto("/orders");
    await expect(page.getByText(shownNumber(order))).toBeVisible();
    const changed = await page.evaluate((id) => {
      let count = 0;
      for (const key of Object.keys(localStorage)) {
        if (!localStorage[key].includes(id)) continue;
        const list = JSON.parse(localStorage[key]);
        if (!Array.isArray(list)) continue;
        localStorage[key] = JSON.stringify(list.map((o) => ({ ...o, orderNumber: "cmoldnumber" })));
        count++;
      }
      return count;
    }, order.id);
    expect(changed).toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByText(shownNumber(order))).toBeVisible();
    await expect(page.getByText(/#ORD-/)).toHaveCount(0);
  });
});

for (const [who, account, home] of [["DR", DR, /\/dr\/dashboard/], ["admin", ADMIN, /\/admin/]]) {
  test(`the ${who} sees how many orders wait for more than 30 minutes`, async ({ browser }) => {
    const order = await placeOrder();
    const context = await browser.newContext({ viewport: PHONE });
    const page = await context.newPage();
    await page.clock.install({ time: Date.now() });
    if (who === "DR") await signInPartner(page, account);
    else {
      const login = await apiFetch("/api/v1/auth/vendor/login", { method: "POST", body: { phone: account.phone, password: passwordFor(account) } });
      await page.addInitScript(({ user, token }) => {
        localStorage.setItem("buildcity_token", token);
        localStorage.setItem("buildcity_auth", JSON.stringify({ ...user, role: "admin", token }));
      }, login.json);
      await page.goto("/admin");
    }
    await expect(page).toHaveURL(home);
    await expect(page.getByText(shownNumber(order)).or(page.getByRole("heading", { name: /Good/ })).first()).toBeVisible();
    await expect(page.getByText(/waiting more than 30 minutes/)).toHaveCount(0);
    await page.clock.runFor(32 * 60_000);
    await expect(page.getByText(/been waiting more than 30 minutes/)).toBeVisible();
    await noSideScroll(page);
    await context.close();
  });
}
