#!/usr/bin/env node
// Guard: only the listed production hosts may be rewritten to the production API, and only the readers that make link
// previews get the short page of a product (server/src/sharePreview.js).
import { readFileSync } from "node:fs";
import { PROD_HOSTS } from "./bc-target.mjs";

const PROD_API = "https://api.buildcity.cloud";
const STAGING_API = "https://api-staging.buildcity.cloud";
const cfg = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
const rewrites = cfg.rewrites || [];
const errors = [];

const conditions = (r, type) => (r.has || []).filter((h) => h.type === type).map((h) => h.value);
const hostsOf = (r) => conditions(r, "host");

// Everything that goes to the API: [address on the site, address on the API]
const TO_API = [["/api/v1/:path*", "/api/v1/:path*"], ["/product/:id", "/api/v1/share/product/:id"]];
for (const [source, path] of TO_API) {
  const rules = rewrites.filter((r) => r.source === source);
  const first = (host) => rules.find((r) => hostsOf(r).length === 0 || hostsOf(r).includes(host));
  for (const host of PROD_HOSTS.filter((h) => h !== "api.buildcity.cloud")) {
    const r = first(host);
    if (!r || r.destination !== PROD_API + path) errors.push(`${source}: ${host} must route to ${PROD_API + path}, got ${r && r.destination}`);
  }
  for (const host of ["staging.buildcity.in", "buildcity-web-git-x-sonevalleyinfra.vercel.app", "random.example.com"]) {
    const r = first(host);
    if (!r || r.destination !== STAGING_API + path) errors.push(`${source}: ${host} must route to ${STAGING_API + path}, got ${r && r.destination}`);
  }
  const last = rules[rules.length - 1];
  if (!last || hostsOf(last).length > 0 || last.destination !== STAGING_API + path) errors.push(`${source}: the last rule must be the staging default for any host`);
  for (const r of rules) {
    if (r.destination.startsWith(PROD_API)) {
      const hs = hostsOf(r);
      if (hs.length !== 1 || !PROD_HOSTS.includes(hs[0])) errors.push(`${source}: a prod API rule must be scoped to one listed host: ${JSON.stringify(r.has)}`);
    }
  }
  if (rules.length !== 4) errors.push(`${source}: expected 4 rules, found ${rules.length}`);
}
if (rewrites.some((r) => r.source === "/api/v1/:path*" && conditions(r, "header").length > 0)) errors.push("/api/v1 rules must not depend on a header");
for (const r of rewrites) {
  if (!TO_API.some(([source]) => source === r.source) && String(r.destination).includes("api.buildcity.cloud")) errors.push(`rule reaches prod API: ${r.source}`);
}

// Link previews: their readers, and nobody else. An app's own browser may name the app, but starts with "Mozilla".
const READERS = [
  "WhatsApp/2.24.6.77 A", "WhatsApp/2.23.20.0 i", "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)", "TelegramBot (like TwitterBot)",
  "Twitterbot/1.0", "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)", "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
];
const PEOPLE = [
  "Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (Linux; Android 14; SM-A145F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.6.77",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0]",
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
];
for (const r of rewrites.filter(({ source }) => source === "/product/:id")) {
  const [readers, ...more] = conditions(r, "header");
  const isReader = (userAgent) => new RegExp(`^(?:${readers})$`).test(userAgent);
  if (!readers || more.length > 0 || r.has.some((h) => h.type === "header" && h.key !== "user-agent")) errors.push("/product rules must look at the user-agent, once");
  else if (!READERS.every(isReader) || PEOPLE.some(isReader)) errors.push(`/product rules must be for link previews only: ${readers}`);
}
if (rewrites.findLastIndex((r) => r.source === "/product/:id") > rewrites.findIndex((r) => r.destination === "/index.html")) errors.push("/product rules must come before the one for index.html");

const noindex = (cfg.headers || []).some((h) => hostsOf(h).includes("staging.buildcity.in") && h.headers.some((x) => x.key === "X-Robots-Tag" && x.value === "noindex"));
if (!noindex) errors.push("missing X-Robots-Tag noindex for staging.buildcity.in");

if (errors.length) {
  console.error("check-vercel-routes FAILED:\n- " + errors.join("\n- "));
  process.exit(1);
}
console.log("check-vercel-routes OK");
