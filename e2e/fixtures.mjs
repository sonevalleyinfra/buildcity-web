import { test as base, expect } from "@playwright/test";
import { PROD_HOSTS } from "./guard.mjs";

// Defence in depth: whatever the app tries, the browser never reaches a production host.
export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.route(
      (url) => PROD_HOSTS.includes(url.hostname.toLowerCase()),
      (route) => route.abort("blockedbyclient")
    );
    await provide(context);
  },
  // The app may still be changing its own address (after a sign-in, say) when a test opens the next page, and then
  // the browser drops one of the two. The second try is alone.
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    page.goto = (url, options) =>
      goto(url, options).catch((err) => {
        if (!/ERR_ABORTED/.test(err.message)) throw err;
        return goto(url, options);
      });
    // The preview sends the content rules of vercel.json: nothing the site does may run into them
    const blocked = [];
    page.on("console", (message) => /Content Security Policy/i.test(message.text()) && blocked.push(message.text()));
    await provide(page);
    expect(blocked).toEqual([]);
  },
});
export { expect };

// The storefront-wide delivery-location picker opens at an unpredictable moment after load (once regions are
// fetched) and blocks every click until a region is chosen. Register a handler that picks the seeded region
// whenever it shows up, so no spec depends on its timing.
export async function autoPickRegion(page, regionName) {
  const heading = page.getByRole("heading", { name: "Choose Delivery Location" });
  await page.addLocatorHandler(heading, async () => {
    await page.getByRole("button", { name: regionName, exact: true }).click();
    await expect(heading).toBeHidden();
  });
}
