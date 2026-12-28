// "Ask BuildCity": a list or a question goes to the AI service, and the page shows prices and a cart from the site's own data.
// The AI service is a stand-in on this machine: each test says what it answers and reads what it was sent.
import { createRequire } from "node:module";
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { ADMIN, REGION_NAME, apiFetch, partnerToken, passwordFor } from "../api.mjs";
import { PRODUCT_NAME, STATE_DIR, runId } from "../state.mjs";

const { startStandIn, says, fails } = createRequire(import.meta.url)("../../server/tests/claudeStandIn.js");

const PHONE = { width: 360, height: 740 };
const CEMENT = `E2E Asked Cement ${runId()}`;
const NOTHING = { jobs: [], list: [], products: [], show: "nothing", reply: "", next: [] };
const line = (said, material, quantity, unit, more = {}) => ({ said, material, product: "", quantity, mm: 0, unit, ...more });

let service;
let admin;
const lastRequest = () => service.requests.at(-1).body;
const codeOf = (body, name) => body.system.map((s) => s.text).join("\n").split("\n").find((l) => l.includes(name))?.split(" ")[0];

test.use({ storageState: path.join(STATE_DIR, "customer.json"), viewport: PHONE });
// Only the local stack talks to the stand-in; staging would ask the real service
test.skip(!process.env.E2E_ASSISTANT_PORT, "needs the local stack");

test.beforeAll(async () => {
  service = await startStandIn(Number(process.env.E2E_ASSISTANT_PORT), () => says({ ...NOTHING, reply: "Namaste." }));
  admin = await partnerToken(ADMIN);
  const { listings } = (await apiFetch("/api/v1/public-catalog")).json;
  if (listings.some((l) => l.name === CEMENT)) return; // set up before a test that failed
  const { vendorId } = listings.find((l) => l.name === PRODUCT_NAME);
  const cement = (await apiFetch("/api/v1/categories")).json.find((c) => c.name === "Cement") || (await apiFetch("/api/v1/categories", { method: "POST", token: admin, body: { name: "Cement" } })).json;
  const master = await apiFetch("/api/v1/master-products", { method: "POST", token: admin, body: { name: CEMENT, categoryId: cement.id, unit: "Bag", suggestedPrice: 333 } });
  const listing = await apiFetch("/api/v1/vendor/listings", { method: "POST", token: admin, body: { masterProductId: master.json.id, vendorId, price: 333, stockQty: 500 } });
  expect(listing.status, JSON.stringify(listing.json)).toBe(201);
});
test.afterAll(() => service?.close());

const box = (page) => page.getByRole("textbox", { name: "Your question or list" });
const send = (page) => page.getByRole("button", { name: "Send", exact: true }).click();

test("a typed list becomes a list with today's prices, and one tap puts it into the cart", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  service.respond = (body) =>
    says({
      ...NOTHING,
      list: [line(`${CEMENT} 20 bori`, "cement", 20, "bag", { product: codeOf(body, CEMENT) }), line("cement", "cement", 0, "other"), line("binding wire 5 kg", "other", 5, "kg")],
      reply: "Aapki list neeche hai.",
      next: ["Delivery kab hogi?"],
    });
  await page.goto("/");
  await page.getByRole("link", { name: "Or write your list or a question" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ask BuildCity" })).toBeVisible();
  await box(page).fill("20 bori cement, cement, binding wire 5 kg. Call 98765 43210");
  await send(page);
  await expect(page.getByText("Aapki list neeche hai.")).toBeVisible();

  // The price list went along, the mobile number didn't
  const { system, messages } = lastRequest();
  expect(system.map((s) => s.text).join("\n")).toMatch(new RegExp(`P\\d+ .*${CEMENT}.*₹333`));
  expect(JSON.stringify(messages)).toContain("20 bori cement");
  expect(JSON.stringify(messages)).not.toContain("43210");

  const need = page.locator('[data-need^="cement"]');
  await expect(need).toContainText("20 bags");
  await expect(need).toContainText("₹6,660"); // 20 x 333, from the site and not from the answer
  await expect(page.getByText("How many bags?")).toBeVisible();
  await expect(page.getByText("“binding wire 5 kg”")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);

  const saved = page.waitForResponse((r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart");
  await need.getByRole("button", { name: /^Add .*to cart$/ }).click();
  await saved;

  // A suggested question is one tap, and the conversation goes along
  service.respond = () => says({ ...NOTHING, reply: "Har roz 8 se 8." });
  await page.getByRole("button", { name: "Delivery kab hogi?" }).click();
  await expect(page.getByText("Har roz 8 se 8.")).toBeVisible();
  expect(lastRequest().messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);

  await page.goto("/cart");
  await expect(page.getByLabel(`${CEMENT} quantity`, { exact: true })).toHaveValue("20");
  const emptied = page.waitForResponse((r) => r.request().method() === "PUT" && new URL(r.url()).pathname === "/api/v1/cart" && r.request().postDataJSON().items.length === 0);
  await page.getByRole("button", { name: `Remove ${CEMENT}` }).click();
  await emptied;
});

test("a photo of a list goes from the home page to the assistant, small and as JPEG", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  service.respond = () => says({ ...NOTHING, list: [line("सीमेंट 50 बोरी", "cement", 50, "bag")], reply: "आपकी पर्ची पढ़ ली है।" });
  await page.goto("/");
  const section = page.getByRole("region", { name: /Got a list from your mason/ });
  const choose = section.getByLabel("Choose a photo");
  await choose.setInputFiles({ name: "list.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
  await expect(section.getByRole("alert")).toContainText("This photo can't be opened.");
  await choose.setInputFiles({ name: "list.png", mimeType: "image/png", buffer: await page.screenshot() });
  await expect(page).toHaveURL(/\/ask$/);
  await expect(page.getByAltText("Your photo")).toBeVisible();
  // A note already written stays when another photo is chosen
  await box(page).fill("Sirf cement chahiye");
  await page.getByLabel("Choose a photo").first().setInputFiles({ name: "list.png", mimeType: "image/png", buffer: await page.screenshot() });
  await send(page);
  await expect(page.getByText("आपकी पर्ची पढ़ ली है।")).toBeVisible();
  expect(JSON.stringify(lastRequest().messages.at(-1).content.filter((c) => c.type === "text"))).toContain("Sirf cement chahiye");
  const [image] = lastRequest().messages.at(-1).content.filter((c) => c.type === "image");
  expect(image.source.media_type).toBe("image/jpeg");
  expect(image.source.data.startsWith("/9j/")).toBe(true);
  expect(image.source.data.length).toBeLessThan(900000);
  await expect(page.locator('[data-need^="cement"]')).toContainText("50 bags");

  // The conversation is still there after a reload, without the photo itself; "Start again" forgets it
  await page.reload();
  await expect(page.getByText("Photo of a list")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("buildcity_ask"))).not.toContain("/9j/");
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByText("For example")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("buildcity_ask"))).toBeNull();
});

test("a question that failed can be sent again, and a stopped one goes back into the box", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  service.respond = () => fails(400, "invalid_request_error");
  await page.goto("/ask?q=PPC%20ya%20OPC%3F");
  await expect(box(page)).toHaveValue("PPC ya OPC?");
  await expect(page).toHaveURL(/\/ask$/); // so that coming back doesn't fill the box again
  await send(page);
  await expect(page.getByRole("alert").filter({ hasText: "The answer didn't come through." })).toBeVisible();
  service.respond = () => says({ ...NOTHING, reply: "Plaster ke liye PPC.", show: "contact" });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Plaster ke liye PPC.")).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Chat on WhatsApp" })).toBeVisible();

  service.respond = () => ({ ...says(NOTHING), waitMs: 30000 });
  await box(page).fill("Aur chhat ke liye?");
  await send(page);
  await expect(page.getByText("Looking at today's prices")).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(box(page)).toHaveValue("Aur chhat ke liye?");
  await expect(page.getByText("Looking at today's prices")).toHaveCount(0);

  // An answer that is not all right reaches the admin
  await page.getByRole("button", { name: "Report this answer" }).click();
  await page.locator("main").getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Thank you. We will look at this answer.")).toBeVisible();
  const notices = (await apiFetch("/api/v1/notifications/me", { token: admin })).json;
  expect(JSON.stringify(notices)).toContain("Asked: PPC ya OPC?");
});

test("while it is switched off, nothing on the site leads to it", async ({ page }) => {
  await autoPickRegion(page, REGION_NAME);
  await page.route(/\/api\/v1\/(public-catalog|cloud-sync)/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), assistant: false } });
  });
  await page.goto("/");
  await expect(page.getByTestId("todays-rates")).toBeVisible();
  await page.goto("/ask");
  await expect(page.getByRole("heading", { name: "This isn't open yet" })).toBeVisible();
  await expect(page.locator('main a[href="tel:+919956886527"]')).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "How much do you need?" })).toBeVisible();
  await expect(page.getByRole("region", { name: /Got a list from your mason/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Help" }).locator("visible=true").first().click();
  const help = page.getByRole("dialog", { name: "How can we help?" });
  await expect(help.getByRole("link", { name: "How delivery works" })).toBeVisible();
  await expect(help.getByRole("link", { name: "Ask about materials and prices" })).toHaveCount(0);
});

test.describe("admin", () => {
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 800 } });

  test("a draft for a description fills the box and is saved only with the product", async ({ page }) => {
    service.respond = () => says({ missing: "", description: "Cement for brickwork and plaster." });
    const description = async () => (await apiFetch("/api/v1/public-catalog")).json.masterProducts.find((p) => p.name === CEMENT).description;
    await page.goto("/vendor/login");
    await page.getByPlaceholder("10-digit number").fill(ADMIN.phone);
    await page.getByPlaceholder("Enter password").fill(passwordFor(ADMIN));
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("button", { name: "Master products" }).click();
    await page.getByRole("searchbox").fill(CEMENT);
    await page.getByRole("button", { name: `Edit ${CEMENT}` }).click();
    const form = page.getByRole("dialog", { name: "Edit master product" });
    await form.getByRole("button", { name: "Write a draft" }).click();
    await expect(form.getByLabel("Description")).toHaveValue("Cement for brickwork and plaster.");
    await expect(form.getByText("Read it before you save.")).toBeVisible();
    expect(lastRequest().messages[0].content).toContain(`Name: ${CEMENT}`);
    expect(await description()).toBeNull();
  });
});
