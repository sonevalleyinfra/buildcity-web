// Pages come in files of their own. A slow or missing file must never look like a dead tap or take the menu away.
import { test, expect, autoPickRegion } from "../fixtures.mjs";
import { REGION_NAME } from "../api.mjs";

const CALCULATOR = /\/assets\/Calculator-[^/]+\.js$/;
const calculatorLink = (page) => page.locator('main a[href^="/calculator"]').first();
const title = (page) => page.getByRole("heading", { level: 1, name: "How much do you need?" });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await autoPickRegion(page, REGION_NAME);
});

test("a tap shows at once that a slow page is on its way", async ({ page }) => {
  let send;
  const held = new Promise((resolve) => { send = resolve; });
  await page.route(CALCULATOR, async (route) => { await held; await route.continue(); });
  await page.goto("/");
  await calculatorLink(page).click();
  await expect(page.getByRole("status", { name: "Loading" })).toBeVisible();
  await expect(page).toHaveURL(/\/calculator/);
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  send();
  await expect(title(page)).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("shop-by-category")).toBeVisible();
});

test("without a connection the menu stays, Back works and the page can be tried again", async ({ page, context }) => {
  await page.goto("/");
  await expect(calculatorLink(page)).toBeVisible();
  await context.setOffline(true);
  await calculatorLink(page).click();
  await expect(page.getByRole("alert").getByText("This page didn't load")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("shop-by-category")).toBeVisible();
  await calculatorLink(page).click();
  await expect(page.getByText("This page didn't load")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(title(page)).toBeVisible();
});

test("a file that is gone after a new release brings the new version, once", async ({ page }) => {
  let asked = 0;
  await page.route(CALCULATOR, (route) => (asked++ === 0 ? route.fulfill({ status: 404, body: "" }) : route.continue()));
  await page.goto("/");
  let loads = 0;
  page.on("load", () => { loads += 1; });
  await calculatorLink(page).click();
  await expect(title(page)).toBeVisible();
  expect(loads).toBe(1);
});
