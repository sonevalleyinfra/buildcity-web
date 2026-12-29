// Launch safety, parts that need no server: catalogue cache, session guard, health check, SMS replies and the SMS cap.
const { createCatalogCache } = require("../src/catalogCache");
const { fewAtOnce } = require("../src/fewAtOnce");
const { createSessionGuard } = require("../src/sessions");
const { createHealthCheck } = require("../src/health");
const { createCheckoutLimiter, createSmsCap } = require("../src/limits");
const { readReply, sendByRoutes, hider } = require("../src/smsService");
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 300) : ""); } };
const quiet = { log() {}, warn() {}, error() {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (r) => `${r.state}:${JSON.parse(r.body).n}`;

async function catalogue() {
  let t = 0, builds = 0, n = 1, broken = false, wait = null;
  const cache = createCatalogCache({
    build: async () => { builds++; const seen = n; if (wait) await wait; if (broken) throw new Error("pool timeout"); return { n: seen, password: "x" }; },
    ttlMs: () => 1000, now: () => t, log: quiet, timeoutMs: 200,
  });
  broken = true;
  ok(await cache.get().then(() => false, () => true), "catalogue: nothing complete yet and a failed read -> error, not an empty shop");
  broken = false;
  const first = await Promise.all(Array.from({ length: 20 }, () => cache.get()));
  ok(builds === 2 && first.every((r) => state(r) === "MISS:1"), "catalogue: 20 visitors at once share one build", builds);
  ok(!first[0].body.includes("password"), "catalogue: password keys are never in the body");
  ok(state(await cache.get()) === "HIT:1" && builds === 2, "catalogue: then served from memory");
  n = 2; cache.invalidate();
  ok(state(await cache.get()) === "MISS:2", "catalogue: a change shows at once");
  broken = true; n = 3; cache.invalidate();
  ok(state(await cache.get()) === "STALE:2", "catalogue: failed build -> last good copy");
  const before = builds;
  ok(state(await cache.get()) === "STALE:2" && builds === before, "catalogue: a failing build isn't repeated by every visitor");
  broken = false; t += 5001;
  ok(state(await cache.get()) === "MISS:3", "catalogue: recovers after the retry time");

  // A build that started before a change must not hide that change
  let release; wait = new Promise((r) => { release = r; });
  cache.invalidate();
  const old = cache.get();
  wait = null; n = 4; cache.invalidate();
  ok(state(await cache.get()) === "MISS:4", "catalogue: a visitor after a change doesn't join the older build");
  release(); await old;
  ok(state(await cache.get()) === "HIT:4", "catalogue: the older build doesn't replace the newer copy");
  wait = new Promise(() => {}); cache.invalidate();
  ok(state(await cache.get()) === "STALE:4", "catalogue: a build that hangs is given up");
}

async function sessionGuard() {
  let t = 0, down = false, reads = 0;
  let user = { role: "VENDOR", status: "ACTIVE", tokenVersion: 1 };
  const guard = createSessionGuard({ user: { findUnique: async () => { reads++; if (down) throw new Error("down"); return user; } } }, { now: () => t, log: quiet });
  const auth = (tokenVersion, role = "VENDOR") => ({ userId: "u1", phone: "9000000001", role, tokenVersion });
  ok((await guard.check(auth(9, "CUSTOMER"))) === "ok" && reads === 0, "sessions: customer tokens are not checked");
  await Promise.all([1, 2, 3].map(() => guard.check(auth(1))));
  ok(reads === 1 && (await guard.check(auth(1))) === "ok" && reads === 1, "sessions: requests share one lookup, then use the cache", reads);
  ok((await guard.check(auth(undefined))) === "ok", "sessions: a token without a version counts as version 1");
  user = { ...user, tokenVersion: 2 };
  ok((await guard.check(auth(2))) === "ok", "sessions: a new login works at once although the cache holds the old version");
  ok((await guard.check(auth(1))) === "expired", "sessions: the token from before the reset is refused");
  user = { ...user, status: "DISABLED" }; guard.clear();
  ok((await guard.check(auth(2))) === "expired", "sessions: a disabled account is refused at once after clear()");
  user = { ...user, status: "ACTIVE" };
  await guard.check(auth(2));
  down = true; t += 60000;
  ok((await guard.check(auth(2))) === "ok", "sessions: database down, seen recently -> keeps working");
  t += 11 * 60000;
  ok((await guard.check(auth(2))) === "unavailable", "sessions: database down, not seen recently -> unavailable, never expired");
}

async function health() {
  let t = 0, pings = 0;
  const hang = createHealthCheck(() => { pings++; return new Promise(() => {}); }, { timeoutMs: 50, now: () => t });
  const at = Date.now();
  const r = await hang();
  ok(r.ok === false && Date.now() - at < 1000, "health: answers in time when the database hangs", r);
  t += 6000; await hang();
  ok(pings === 1, "health: a hanging query isn't repeated by every probe", pings);
  t += 60000; await hang();
  ok(pings === 2, "health: but is tried again later", pings);
  const good = createHealthCheck(async () => 1);
  ok((await good()).ok === true, "health: ok when the database answers");
}

async function sms() {
  const bad = [
    [200, '{"status":"error","message":"Insufficient balance"}'], [200, '[{"status":"error"}]'], [200, "Wrong API key"],
    [200, "Template not matched"], [200, '{"success":false}'], [200, "<html>login</html>"], [500, '{"status":"success"}'],
    [200, '{"raw":"ERROR: invalid sender"}'],
  ];
  const good = [[200, '{"status":"success","message":"Submitted"}'], [200, '{"message":"Message submitted successfully"}'], [200, "SUBMIT_SUCCESS | 1234"], [200, "1234567890"]];
  ok(bad.every(([s, b]) => !readReply(s, b).ok), "SMS: error replies are not delivered, also with HTTP 200", bad.filter(([s, b]) => readReply(s, b).ok));
  ok(good.every(([s, b]) => readReply(s, b).ok), "SMS: normal replies are accepted", good.filter(([s, b]) => !readReply(s, b).ok));

  const lines = [];
  const log = { log: (m) => lines.push(m), error: (m) => lines.push(m) };
  const tried = [];
  const route = (name, reply) => ({ name, send: async () => { tried.push(name); if (reply instanceof Error) throw reply; return reply; } });
  const hide = hider(["123456", "KEY/1", "9876543210"]);
  const r = await sendByRoutes([
    route("a", { status: 200, body: '{"status":"error","message":"wrong api key KEY/1 for 9876543210 otp 123456"}' }),
    route("b", new Error("connect https://x/?apikey=KEY%2F1")),
    route("c", { status: 200, body: '{"status":"success"}' }),
  ], hide, log);
  ok(r.success && tried.join() === "a,b,c", "SMS: goes on to the next route after an error body or a dead line", tried);
  const text = lines.join("\n");
  ok(/wrong api key/.test(text) && !/123456|KEY\/1|KEY%2F1|9876543210/.test(text), "SMS: the provider's error is logged without OTP, key or number", text);
  const none = await sendByRoutes([route("a", { status: 200, body: "low balance" })], hide, log);
  ok(none.success === false && /SMS ALERT/.test(lines.join("\n")), "SMS: every route failed -> not a success, loud log line");

  await smsRoutes();

  let t = 0; const alerts = [];
  const cap = createSmsCap({ max: 10, now: () => t, log: { error: (m) => alerts.push(m) } });
  const taken = Array.from({ length: 12 }, () => cap.take());
  ok(taken.filter(Boolean).length === 10 && !taken[11] && alerts.length === 2, "SMS cap: stops at the cap, warns at 80% and at the cap", { taken, alerts });
  t += 3600001;
  ok(cap.take() === true, "SMS cap: starts again the next hour");
  const shared = createSmsCap({ max: 10, now: () => t, log: { error() {} } });
  const fresh = Array.from({ length: 12 }, () => shared.take({ isNew: true })).filter(Boolean).length;
  const known = Array.from({ length: 12 }, () => shared.take()).filter(Boolean).length;
  ok(fresh === 8 && known === 2, "SMS cap: new numbers can't use up the part of those with an account", { fresh, known });
}

// The real send function, with both gateway addresses pointed at a local server
async function smsRoutes() {
  const http = require("http"), https = require("https");
  const appEnv = require("../src/appEnv");
  const kept = [http.request, https.request, appEnv.isProduction, console.log, console.error, globalThis.fetch, process.env.SMS_USERNAME, process.env.SMS_APIKEY];
  const asked = [], lines = [];
  const server = http.createServer((q, a) => { asked.push(q.headers.via); a.end(q.headers.via === "https" ? '{"status":"error","message":"low balance"}' : '{"status":"success"}'); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const to = (via) => (o, cb) => kept[0].call(http, { host: "127.0.0.1", port: server.address().port, path: o.path, headers: { via } }, cb);
  try {
    Object.assign(process.env, { SMS_USERNAME: "someuser", SMS_APIKEY: "somekey" });
    http.request = to("http"); https.request = to("https");
    globalThis.fetch = async () => { asked.push("relay"); throw new Error("no relay"); };
    appEnv.isProduction = () => true;
    console.log = console.error = (m) => lines.push(m);
    const sent = await require("../src/smsService").sendRealSMSOTP("9876543210", "123456");
    https.request = (o, cb) => { const q = kept[0].call(http, { host: "127.0.0.1", port: 1 }, cb); return q; };
    const second = await require("../src/smsService").sendRealSMSOTP("9876543210", "123456");
    Object.assign(console, { log: kept[3], error: kept[4] });
    ok(sent.success && asked.slice(0, 2).join() === "https,http", "SMS: HTTPS first, plain HTTP when HTTPS answers with an error", asked);
    ok(second.success && asked.length === 3, "SMS: HTTPS can't connect -> the OTP still goes out", asked);
    ok(!/123456|somekey|someuser|9876543210/.test(lines.join()) && /low balance/.test(lines.join()), "SMS: the send logs the reason, no secrets", lines);
  } finally {
    [http.request, https.request, appEnv.isProduction, console.log, console.error, globalThis.fetch] = kept;
    for (const [k, v] of [["SMS_USERNAME", kept[6]], ["SMS_APIKEY", kept[7]]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    server.close();
  }
}

async function takingTurns() {
  const run = fewAtOnce({ atOnce: 2, waiting: 3 });
  let now = 0, most = 0;
  const work = (n) => async () => { most = Math.max(most, ++now); await sleep(10); now -= 1; if (n === 1) throw new Error("no"); return n; };
  const all = await Promise.allSettled(Array.from({ length: 7 }, (_, n) => run(work(n))));
  const busy = all.filter((r) => r.value?.busy).length;
  ok(most === 2 && busy === 2 && all[1].status === "rejected" && all[4].value.value === 4, "few at once: 2 run, 3 wait, the rest are turned away", { most, busy, all });
  ok((await run(work(9))).value === 9 && now === 0, "few at once: open again afterwards, also after an error");
}

async function orderLimit() {
  const app = require("express")();
  app.post("/", (req, res, next) => { req.auth = { userId: req.get("who") }; next(); }, createCheckoutLimiter(2), (req, res) => res.status(Number(req.get("answer"))).end());
  const server = await new Promise((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const order = async (who, answer) => (await fetch(`http://127.0.0.1:${server.address().port}/`, { method: "POST", headers: { who, answer } })).status;
  const got = [];
  for (const [who, answer] of [["a", 400], ["a", 409], ["a", 201], ["a", 201], ["a", 201], ["b", 201]]) got.push(await order(who, answer));
  server.close();
  ok(got.join() === "400,409,201,201,429,201", "orders: a limit for each customer, refused tries don't count", got);
}

(async () => {
  await takingTurns();
  await orderLimit();
  await catalogue();
  await sessionGuard();
  await health();
  await sms();
  await sleep(0);
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
