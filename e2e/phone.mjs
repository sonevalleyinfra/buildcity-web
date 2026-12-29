// The partner app on an Android phone, without Android: Capacitor's own bridge file runs in the page, so the app's code
// for messages works as it does on a phone, and this file answers in place of the phone. What the server sends is read
// from its outbox (outside production nothing leaves the server) and handed to the phone by the test.
import fs from "node:fs";
import { expect } from "@playwright/test";
import { ADMIN, apiFetch, partnerToken } from "./api.mjs";

const BRIDGE = fs.readFileSync(new URL("../node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js", import.meta.url), "utf8");
const USER_AGENT = "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 BuildCityPartner";

// The plugins the page finds on the phone, and what each of their methods answers
const METHODS = {
  PushNotifications: {
    checkPermissions: (phone) => ({ receive: phone.allowed }),
    requestPermissions: (phone) => ({ receive: phone.ask() }),
    register: (phone) => void setTimeout(() => phone.emit("PushNotifications", "registration", { value: phone.address }), 0),
    createChannel: () => {},
  },
  LocalNotifications: {
    checkPermissions: (phone) => ({ display: phone.allowed }),
    requestPermissions: (phone) => ({ display: phone.ask() }),
    areEnabled: (phone) => ({ value: phone.allowed === "granted" }),
    createChannel: () => {},
    listChannels: (phone) => ({ channels: [{ id: "vendor_order_alerts", importance: phone.channel }] }),
    schedule: (phone, { notifications }) => {
      phone.shown.push(...notifications);
      return { notifications: notifications.map(({ id }) => ({ id })) };
    },
  },
  App: { getInfo: () => ({ version: "1.2", build: "12" }), exitApp: () => {} },
};
const HEADERS = Object.entries(METHODS).map(([name, methods]) => ({
  name, methods: [...[...Object.keys(methods), "removeAllListeners"].map((m) => ({ name: m, rtype: "promise" })), { name: "addListener" }, { name: "removeListener" }],
}));

/**
 * Opens the partner app on a phone of its own. address: where the server sends this phone's messages.
 * answer: what the person says when Android asks whether the app may send messages ("granted" or "denied").
 */
export async function openPartnerApp(browser, { address, answer = "granted" }) {
  const context = await browser.newContext({ userAgent: USER_AGENT, viewport: { width: 360, height: 740 }, baseURL: process.env.E2E_BASE_URL });
  await context.route(/buildcity\.(cloud|in)/, (route) => route.abort()); // stays on this machine
  const page = await context.newPage();
  const phone = {
    page, context, address, answer,
    allowed: "prompt", // what Android says about messages now
    channel: 5, // how loud the person left the order alerts; 0 is off
    asked: 0, // how often Android has asked
    shown: [], // messages the open app put on the screen itself
    listeners: [],
    kept: [], // told as soon as somebody listens
    ask() {
      if (phone.allowed === "granted" || phone.asked >= 2) return phone.allowed; // Android asks twice at most
      phone.asked++;
      phone.allowed = phone.answer;
      return phone.allowed;
    },
    async emit(plugin, event, data) {
      const ears = phone.listeners.filter((l) => l.plugin === plugin && l.event === event);
      if (ears.length === 0) phone.kept.push({ plugin, event, data });
      for (const { callbackId } of ears) await tell({ callbackId, pluginId: plugin, methodName: "addListener", save: true, success: true, data });
    },
    /** A message of the server arrives while the app is open */
    receive: ({ data, notification }) => phone.emit("PushNotifications", "pushNotificationReceived", { id: "1", data, ...notification }),
    /** A message of the server that Android has shown is tapped */
    tap: ({ data }) => phone.emit("PushNotifications", "pushNotificationActionPerformed", { actionId: "tap", notification: { id: "1", data } }),
    /** A message that the open app has shown is tapped */
    tapShown: (notification) => phone.emit("LocalNotifications", "localNotificationActionPerformed", { actionId: "tap", notification }),
  };
  const tell = (result) => page.evaluate((json) => window.androidBridge.onmessage({ data: json }), JSON.stringify(result)).catch(() => {}); // the page may just be leaving

  await page.exposeFunction("toPhone", async (json) => {
    const { callbackId, pluginId, methodName, options } = JSON.parse(json);
    if (!callbackId) {
      phone.listeners = []; // a new page
    } else if (methodName === "addListener") {
      const { eventName: event } = options;
      phone.listeners.push({ callbackId, plugin: pluginId, event });
      const due = phone.kept.filter((k) => k.plugin === pluginId && k.event === event);
      phone.kept = phone.kept.filter((k) => !due.includes(k));
      for (const { data } of due) await phone.emit(pluginId, event, data);
    } else if (methodName === "removeListener") {
      phone.listeners = phone.listeners.filter((l) => l.callbackId !== options.callbackId);
    } else if (pluginId !== "Console") {
      if (methodName === "removeAllListeners") phone.listeners = phone.listeners.filter((l) => l.plugin !== pluginId);
      const data = METHODS[pluginId]?.[methodName]?.(phone, options) || {};
      await tell({ callbackId, pluginId, methodName, success: true, data });
    }
  });
  await page.addInitScript((headers) => {
    window.androidBridge = { postMessage: (json) => window.toPhone(json) };
    window.Capacitor = { PluginHeaders: headers };
    window.toPhone("{}");
  }, HEADERS);
  await page.addInitScript(BRIDGE);
  await page.goto("/vendor/login");
  return phone;
}

let admin;
/** What the server has sent to this phone so far, the newest first */
export async function sentTo(address) {
  admin ||= await partnerToken(ADMIN);
  const { json } = await apiFetch("/api/v1/_staging/outbox", { token: admin });
  return json.entries.filter((e) => e.kind === "push" && e.payload.message.token === address).map((e) => e.payload.message);
}

/** Waits for a message with this title; it may arrive a moment after what it is about */
export async function messageTo(address, title) {
  let found;
  await expect.poll(async () => {
    found = (await sentTo(address)).find((m) => m.notification.title === title);
    return found ? title : (await sentTo(address)).map((m) => m.notification.title).join(" | ");
  }).toBe(title);
  return found;
}
