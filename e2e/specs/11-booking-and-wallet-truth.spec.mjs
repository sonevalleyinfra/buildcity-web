// The app must not tell a customer something it does not know (issue #94).
import path from "node:path";
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { REGION_NAME, STATE_DIR } from "../state.mjs";

test.use({ storageState: path.join(STATE_DIR, "customer.json") });

test("a service booking says it is not sent until the customer sends it on WhatsApp", async ({ page, context }) => {
  await context.route("https://wa.me/**", (route) => route.fulfill({ contentType: "text/html", body: "WhatsApp" }));
  await page.setViewportSize({ width: 360, height: 740 });
  await autoPickRegion(page, REGION_NAME);
  await page.goto("/services/construction?step=details&mode=without_material");
  await page.getByPlaceholder("e.g. Rahul Sharma").fill("E2E Booking");
  await page.getByPlaceholder("10-digit Mobile Number").fill("1000000000");
  await page.getByPlaceholder(/^e\.g\. Plot No/).fill("Plot 1, E2E Lane");
  await page.getByRole("button", { name: /Book Free Varanasi Site Visit/ }).click();

  const main = page.getByRole("main");
  const send = main.getByRole("link", { name: "Send Booking on WhatsApp" });
  const saysNotSent = async () => {
    await expect(main).toContainText("Not sent yet");
    await expect(main).toContainText("BuildCity gets your request only when you send it on WhatsApp");
    await expect(page.locator("body")).not.toContainText(/confirmed|scheduled/i);
  };
  await saysNotSent();

  // Visible without scrolling, and not under the bottom bar
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await expect(send).toBeInViewport({ ratio: 1 });
    await send.click({ trial: true });
    expect(await page.evaluate(() => window.scrollY), `scrolled at ${width} px`).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `page width at ${width} px`).toBeLessThanOrEqual(width);
  }

  const reference = (await main.getByText(/^BC-VNS-\d{6}$/).textContent()).trim();
  const [whatsapp] = await Promise.all([page.waitForEvent("popup"), send.click()]);
  await whatsapp.waitForURL(/^https:\/\/wa\.me\//);
  const url = new URL(whatsapp.url());
  expect(url.pathname).toBe("/919956886527");
  for (const detail of [reference, "E2E Booking (+91 1000000000)", "Address: Plot 1, E2E Lane"]) {
    expect(url.searchParams.get("text")).toContain(detail);
  }

  // Opening WhatsApp does not prove that the message was sent
  await whatsapp.close();
  await page.bringToFront();
  await saysNotSent();
});

test("Profile shows the wallet balance from the server, not the sum of the latest transactions", async ({ page }) => {
  let wallet;
  await page.route((url) => url.pathname === "/api/v1/wallet", (route) => route.fulfill({ json: { success: true, ...wallet } }));
  await autoPickRegion(page, REGION_NAME);
  const card = page.getByRole("button", { name: /Wallet/ }).filter({ hasText: "Passbook" });
  const passbook = page.locator("div.fixed").filter({ has: page.getByRole("heading", { name: "Wallet Passbook" }) });

  // The server sends only the latest 50 transactions; here they add up to 120
  const transactions = Array.from({ length: 50 }, (_, i) => ({
    id: `t${i}`,
    type: "ORDER_CASHBACK",
    description: `Cashback ${i + 1}`,
    amount: i === 0 ? 71 : 1,
    createdAt: new Date(Date.UTC(2026, 0, 50 - i)).toISOString(),
  }));
  wallet = { balance: 500, transactions };
  await page.goto("/profile");
  await expect(card).toContainText("₹500");
  await card.click();
  await expect(passbook).toContainText("₹500");
  await expect(passbook.getByText(/^Cashback \d+$/)).toHaveCount(50);

  wallet = { balance: 0, transactions: [] };
  await page.reload();
  await expect(card).toContainText(/₹0(?!\d)/);
  await card.click();
  await expect(passbook).toContainText(/₹0(?!\d)/);
  await expect(passbook).toContainText("No transactions yet");
});
