// Messages in the partner app, on phones that stand in for Android (phone.mjs): a rep hears of a new shop and a tap leads
// to it, the shop hears that it is approved and of its orders, a phone rings for one person at a time, and the app says
// when the phone keeps its messages back.
import { randomInt } from "node:crypto";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, DR, REGION_NAME, VENDOR, apiFetch, customerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME } from "../state.mjs";
import { messageTo, openPartnerApp, sentTo } from "../phone.mjs";

const RUN = randomInt(10000, 100000);
const OTP = process.env.STAGING_OTP || "654321";
const SHOP = { phone: `10000${RUN}`, name: `Assi Traders ${RUN}`, password: `Assi-${randomInt(1e8, 1e9)}` };
const phones = [];

const signIn = async ({ page }, phone, password) => {
  await page.getByPlaceholder("10-digit number").fill(phone);
  await page.getByPlaceholder("Enter password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
};
const tabOf = ({ page }, name) => page.getByRole("navigation", { name: "Main" }).locator("visible=true").getByRole("button", { name });
const newPhone = async (browser, options) => {
  const phone = await openPartnerApp(browser, { ...options, address: `${options.address}-${RUN}` });
  phones.push(phone);
  await autoPickRegion(phone.page, REGION_NAME);
  return phone;
};
const order = async () => {
  const { listings, regions } = (await apiFetch("/api/v1/public-catalog")).json;
  const item = listings.find((l) => l.name === PRODUCT_NAME);
  const res = await apiFetch("/api/v1/orders/checkout", {
    method: "POST", token: customerToken(),
    body: { items: [{ id: item.id, name: PRODUCT_NAME, quantity: 1 }], regionId: regions.find((r) => r.name === REGION_NAME).id, address: { fullName: "Playwright Customer", street: "33 Test Road", pincode: "221005" } },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(201);
  return res.json.order;
};
// What the server has sent to this phone about a new order. Other news comes at a time of its own: products that were
// approved a while ago, or an order of an earlier test that is late by now.
const sentAbout = async ({ address }, { orderNumber }) =>
  (await sentTo(address)).filter((m) => /NEW_ORDER$/.test(m.data.type) && m.notification.body.includes(`#${orderNumber} `));

test.afterEach(async () => {
  for (const { context } of phones.splice(0)) await context.close();
});

test("a new shop: the rep's phone rings, a tap leads to the shop, and the shop hears that it is approved", async ({ browser }, info) => {
  const rep = await newPhone(browser, { address: "rep" });
  await signIn(rep, DR.phone, passwordFor(DR));
  await expect(rep.page).toHaveURL(/\/dr\/dashboard/);

  const shop = await newPhone(browser, { address: "shop" });
  const { page } = shop;
  await page.getByRole("button", { name: "Become a partner" }).click();
  await page.getByLabel("Shop name").fill(SHOP.name);
  await page.getByLabel("Owner's name").fill("Suresh Gupta");
  await page.getByPlaceholder("10-digit number").fill(SHOP.phone);
  await page.getByLabel("Choose a password").fill(SHOP.password);
  await page.getByRole("button", { name: "Send OTP" }).click();
  await page.getByPlaceholder("Enter SMS OTP").fill(OTP);
  await page.getByRole("button", { name: "Register as partner" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Request sent" })).toBeVisible();

  const news = await messageTo(rep.address, "A new shop wants to sell");
  expect(news.notification.body).toContain(SHOP.name);
  await rep.tap(news);
  await expect(tabOf(rep, /^Vendors/)).toHaveAttribute("aria-current", "page");
  const row = rep.page.getByTestId("staff-row").filter({ hasText: SHOP.name });
  await expect(row).toContainText("Waiting for approval");
  await rep.page.screenshot({ path: info.outputPath("rep-new-shop.png"), animations: "disabled" });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row).toContainText("Active");

  await messageTo(shop.address, "Your shop is approved");
  await page.getByRole("button", { name: "Go to sign in" }).click();
  await signIn(shop, SHOP.phone, SHOP.password);
  await expect(page).toHaveURL(/\/vendor\/dashboard/);
});

test("a new order rings once on the open app, and a tap leads the admin and the shop to it", async ({ browser }) => {
  const shop = await newPhone(browser, { address: "seller" });
  await signIn(shop, VENDOR.phone, passwordFor(VENDOR));
  await expect(shop.page).toHaveURL(/\/vendor\/dashboard/);
  await expect(tabOf(shop, /^Orders/)).toHaveAttribute("aria-current", "page");
  const admin = await newPhone(browser, { address: "admin" });
  await signIn(admin, ADMIN.phone, passwordFor(ADMIN));
  await expect(admin.page).toHaveURL(/\/admin/);
  await expect.poll(() => [shop, admin].map((p) => p.listeners.filter((l) => l.event === "pushNotificationReceived").length)).toEqual([1, 1]);

  const made = await order();
  const { id: orderId, orderNumber } = made;
  await expect.poll(async () => (await sentAbout(shop, made)).length).toBe(1);
  const [toShop] = await sentAbout(shop, made);
  expect(toShop.data.orderNumber).toBe(orderNumber);
  await shop.receive(toShop);
  await expect.poll(() => shop.shown.length).toBe(1);

  await expect.poll(async () => (await sentAbout(admin, made)).length).toBe(1);
  const [toAdmin] = await sentAbout(admin, made);
  await admin.receive(toAdmin);
  await expect.poll(() => admin.shown.length).toBe(1);
  await admin.tapShown(admin.shown[0]);
  await expect(admin.page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await expect(admin.page.getByText(`#${orderNumber}`).first()).toBeVisible();

  // A tap on the message of the new order, and on the one that says it is still waiting
  for (const data of [toShop.data, { type: "ORDER_WAITING", tab: "orders", orderId, orderNumber }, { type: "ORDER_WAITING", tab: "orders" }]) {
    await tabOf(shop, /^Products/).click();
    await expect(shop.page.getByText(`#${orderNumber}`)).toHaveCount(0);
    await shop.tap({ data });
    await expect(shop.page.getByText(`#${orderNumber}`).first()).toBeVisible();
  }
});

test("messages switched off on the phone: the app says so until they are on again", async ({ browser }, info) => {
  const phone = await newPhone(browser, { address: "quiet", answer: "denied" });
  const { page } = phone;
  const notice = page.getByRole("status").filter({ hasText: "Messages are off on this phone." });
  const turnOn = notice.getByRole("button", { name: "Turn on" });
  await signIn(phone, VENDOR.phone, passwordFor(VENDOR));
  await expect(notice).toContainText("It won't ring when an order comes in.");
  await page.screenshot({ path: info.outputPath("off.png"), animations: "disabled" });

  // Android asks twice at most; after that only its settings help
  expect(phone.asked).toBe(2);
  await turnOn.click();
  await expect(notice).toContainText("Settings, then Apps, BuildCity Partner, Notifications");
  await expect(turnOn).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("settings.png"), animations: "disabled" });
  const listens = () => phone.listeners.some((l) => l.event === "pushNotificationReceived");
  expect(listens()).toBe(false);

  // Switched on there. The server has known this phone since the sign-in, so the next order rings.
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  phone.allowed = "granted";
  await comeBack();
  await expect(notice).toHaveCount(0);
  expect(listens()).toBe(true);
  const { orderNumber } = await order();
  await expect.poll(async () => (await sentTo(phone.address)).some((m) => m.data.orderNumber === orderNumber)).toBe(true);

  // Only the order alerts are switched off
  phone.channel = 0;
  await comeBack();
  await expect(turnOn).toBeVisible();
});

test("the phone rings for the person signed in on it, and for nobody after that", async ({ browser }) => {
  const phone = await newPhone(browser, { address: "shared" });
  const { page } = phone;
  await signIn(phone, VENDOR.phone, passwordFor(VENDOR));
  await expect(page).toHaveURL(/\/vendor\/dashboard/);
  // The shop's second phone stays signed in: all phones of a shop are sent an order together, so it shows when that was
  const second = { address: `second-${RUN}` };
  const session = await page.evaluate(() => localStorage.getItem("buildcity_token"));
  expect((await apiFetch("/api/v1/vendor/fcm-token", { method: "POST", token: session, body: { token: second.address } })).status).toBe(200);
  const rung = (who, made) => expect.poll(async () => (await sentAbout(who, made)).map((m) => m.data.type));
  await rung(phone, await order()).toEqual(["NEW_ORDER"]);

  const forgotten = page.waitForResponse(/\/vendor\/fcm-token\/deregister$/);
  await page.getByRole("banner").getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByPlaceholder("Enter password")).toBeVisible();
  expect((await forgotten).status()).toBe(200);
  expect(phone.listeners.filter((l) => l.plugin === "PushNotifications")).toEqual([]);
  const afterwards = await order();
  await rung(second, afterwards).toEqual(["NEW_ORDER"]);
  expect(await sentAbout(phone, afterwards)).toEqual([]);

  await signIn(phone, DR.phone, passwordFor(DR));
  await expect(page).toHaveURL(/\/dr\/dashboard/);
  await expect.poll(() => phone.listeners.filter((l) => l.event === "pushNotificationReceived").length).toBe(1);
  await rung(phone, await order()).toEqual(["STAFF_NEW_ORDER"]);
});
