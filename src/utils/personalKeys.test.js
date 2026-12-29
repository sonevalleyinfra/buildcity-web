import test from "node:test";
import assert from "node:assert/strict";
import { forgetPerson } from "./personalKeys.js";

test("logging out removes what belongs to the person and keeps the shop", () => {
  const gone = ["buildcity_orders_customer_1", "buildcity_orders_admin_summary", "buildcity_addresses_9876543210", "buildcity_wallet_u1", "buildcity_vendor_orders_v1", "buildcity_admin_vendors", "buildcity_admin_drs", "buildcity_notifs_u1", "vendor_fcm_token"];
  const kept = ["buildcity_region", "buildcity_all_regions", "buildcity_cart_guest", "buildcity_cart_9876543210", "buildcity_admin_products", "buildcity_admin_banners", "buildcity_assistant_open", "buildcity_permanent_device_token", "other"];
  const map = new Map([...gone, ...kept].map((key) => [key, "x"]));
  forgetPerson({ get length() { return map.size; }, key: (i) => [...map.keys()][i], removeItem: (key) => map.delete(key) });
  assert.deepEqual([...map.keys()], kept);
  assert.doesNotThrow(() => forgetPerson(undefined));
});
