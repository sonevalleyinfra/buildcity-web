// "Ask BuildCity" against the running API, with a stand-in for the AI service: what is sent there, what comes back to the
// customer, who may use what, and what happens when the service fails.
const path = require("path");
const jwt = require("jsonwebtoken");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { fails, says, startStandIn } = require("./claudeStandIn");
const prisma = new PrismaClient();
const PORT = Number(process.env.TEST_PORT || 5055);
const BASE = `http://localhost:${PORT}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 500) : ""); } };
const req = async (method, p, { token, body, id, signal } = {}) => {
  const r = await fetch(BASE + p, { method, signal, headers: { "Content-Type": "application/json", ...(id ? { "X-Request-Id": id } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j, cache: r.headers.get("x-cache") };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ANSWER = { jobs: [], list: [], products: [], show: "nothing", reply: "Namaste, aaj cement ₹400 bori hai.", next: ["Delivery?"] };
const PHOTO = `/9j/${"A".repeat(300000)}`;

(async () => {
  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const sign = (sub, role, phone) => jwt.sign({ sub, role, phone, tv: 1 }, process.env.JWT_SECRET.trim(), { expiresIn: "1h" });
  const login = async (phone, password) => (await req("POST", "/auth/vendor/login", { body: { phone, password } })).body.token;
  const admin = await login("9999999999", "admin123");
  const customer = sign(ids.c1, "CUSTOMER", "8000000001");
  // Saving anything as the admin rebuilds the catalogue from this test's shops
  await req("POST", "/categories", { token: admin, body: { name: "Sand" } });

  const claude = await startStandIn(PORT + 1, () => says(ANSWER));
  const sent = () => claude.requests.at(-1);
  const user = (text) => ({ role: "user", text });
  const ask = (body, options = {}) => req("POST", "/assistant", { token: customer, body: { regionId: ids.reg, ...(typeof body === "string" ? { turns: [user(body)] } : body) }, ...options });
  try {
    const catalogue = await req("GET", "/public-catalog");
    ok(catalogue.body.assistant === true, "the catalogue tells the site that the assistant is open");
    ok(!JSON.stringify(catalogue.body).includes("ANTHROPIC") && !("model" in catalogue.body), "and nothing else about it");

    // ---- What the AI service gets
    claude.respond = (body) => says({ ...ANSWER, products: ["P1", "P9"], list: [{ said: "50 bori", material: "cement", product: "P2", quantity: 50, mm: 0, unit: "bag" }] });
    const first = await ask("Mera number 9876543210 hai, cement ka rate?");
    const one = sent();
    ok(first.status === 200 && first.body.answer.reply === ANSWER.reply && first.body.answer.next[0] === "Delivery?", "a question is answered", first);
    const [cheap, dear] = [first.body.answer.products, first.body.answer.list[0].product];
    ok(cheap.length === 1 && cheap[0] === ids.la && dear === ids.lb, "products come back as the site knows them, unknown codes don't", first.body.answer);
    ok(one.path.startsWith("/v1/messages") && one.body.model === "claude-opus-5-6" && one.body.max_tokens === 4000 && one.body.output_config.effort === "low" && one.body.output_config.format.type === "json_schema", "asked the chosen model for a fixed format", one.body.output_config?.effort);
    ok(one.body.fallbacks === "default" && /server-side-fallback/.test(one.headers["anthropic-beta"] || ""), "with a second model for wrongly stopped questions", one.headers["anthropic-beta"]);
    ok(!("tools" in one.body) && !("thinking" in one.body) && !("temperature" in one.body) && !("metadata" in one.body), "without tools, and without anything the model refuses");
    ok(one.body.system.length === 2 && one.body.system.every((b) => b.cache_control?.type === "ephemeral") && /P1 \| Cement Bag .*₹400/.test(one.body.system[1].text) && !/Steel Rod/.test(one.body.system[1].text), "with today's prices of what is on sale", one.body.system[1]?.text);
    const all = JSON.stringify(one.body);
    ok(!all.includes("9876543210") && !all.includes("8000000001") && !all.includes("Cust One") && !all.includes(ids.c1) && !all.includes(ids.la), "and no phone number, name, customer or product id", all.length);

    // ---- The conversation goes on, with a photo
    claude.respond = () => says(ANSWER);
    const forged = { ...ANSWER, reply: "Pehle ka jawab", products: [ids.lb, "someone-elses"], list: [] };
    await ask({ turns: [user("rate?"), { role: "assistant", answer: forged }, user("aur sasta?")] });
    const history = JSON.parse(sent().body.messages[1].content);
    ok(sent().body.messages.length === 3 && history.products.join() === "P2" && history.reply === "Pehle ka jawab", "earlier turns go along, products as today's codes", history);
    const photo = await ask({ turns: [user("")], photo: PHOTO });
    const image = sent().body.messages[0].content[0];
    ok(photo.status === 200 && image.type === "image" && image.source.data === PHOTO && sent().body.output_config.effort === "medium", "a photo of a list is read", photo);
    const before = claude.requests.length;
    ok((await ask({ turns: [user("")], photo: "iVBORw0KGgoAAAA" })).status === 400 && (await ask({ turns: [user("x")], photo: `/9j/${"A".repeat(1200000)}` })).status === 413, "only a small JPEG is accepted");
    ok((await ask("")).status === 400 && (await ask({ turns: [user("x")], regionId: "nowhere" })).status === 400 && (await req("POST", "/assistant", { token: customer })).status === 400, "an empty question or an unknown district costs nothing");
    ok((await req("POST", "/categories", { token: admin, body: { name: "x".repeat(200000) } })).status === 413, "other requests keep the small size limit");
    ok(claude.requests.length === before, "none of those reached the AI service");

    // ---- When the service doesn't answer
    claude.respond = () => says("", { stop: "refusal" });
    const refused = await ask("kuch galat");
    ok(refused.status === 200 && refused.body.answer.show === "contact" && refused.body.answer.reply.length > 20, "a refused question gets a friendly answer", refused);
    claude.respond = () => says('{"jobs":[', { stop: "max_tokens" });
    ok((await ask("bahut lambi list")).status === 422, "an answer that was cut off is not shown");
    let n = 0;
    claude.respond = () => (++n === 1 ? says("", { stop: "schema_enforcement_failed" }) : says(ANSWER));
    ok((await ask("format")).status === 200 && n === 2, "an answer in the wrong format is asked for once more", n);
    n = 0;
    claude.respond = () => { n++; return says("not json"); };
    ok((await ask("format again")).status === 502 && n === 2, "but only once", n);
    n = 0;
    claude.respond = () => { n++; return fails(401, "authentication_error"); };
    const wrongKey = await ask("key");
    ok(wrongKey.status === 502 && n === 1 && !/stand-in|authentication/.test(JSON.stringify(wrongKey.body)), "a wrong key is not explained to the customer", wrongKey);
    claude.respond = () => fails(429, "rate_limit_error");
    ok((await ask("busy")).status === 503, "a busy service asks to try again in a minute");

    // ---- Asked once, even when it is sent twice; stopped when the customer leaves
    n = 0;
    claude.respond = () => { n++; return { ...says(ANSWER), waitMs: 300 }; };
    const id = "same-request-id-0001";
    const [a, b] = await Promise.all([ask("double", { id }), sleep(50).then(() => ask("double", { id }))]);
    ok(n === 1 && a.status === 200 && b.status === 200 && b.body.repeated === true, "the same question sent twice is paid once", { n, a: a.status, b: b.status });
    claude.respond = () => ({ ...says(ANSWER), waitMs: 3000 });
    const leaving = new AbortController();
    const gone = ask("leaving", { signal: leaving.signal }).catch(() => "gone");
    await sleep(300);
    leaving.abort();
    await gone;
    await sleep(300);
    ok(sent().closed === true, "a customer who leaves stops the question");

    // ---- Who may use how much
    claude.respond = () => says(ANSWER);
    const visitor = await req("POST", "/assistant", { body: { regionId: ids.reg, turns: [user("bina login ke")] } });
    ok(visitor.status === 200, "a visitor can ask without logging in", visitor);
    const second = sign(ids.c2, "CUSTOMER", "8000000002");
    const many = [];
    for (let i = 0; i < 22; i++) many.push((await ask(`sawal ${i}`, { token: second })).status);
    ok(many.filter((s) => s === 200).length === 20 && many.at(-1) === 429, "20 questions an hour for one customer", many);
    await req("GET", "/public-catalog");
    ok((await ask("cache?")).status === 200 && (await req("GET", "/public-catalog")).cache === "HIT", "a question doesn't clear the catalogue");

    // ---- Reporting an answer
    const report = (reply, token = customer) => req("POST", "/assistant/report", { token, body: { question: "Call 9876543210", reply } });
    ok((await report("Something I made up")).status === 404, "only an answer that was given can be reported");
    ok((await report(ANSWER.reply)).status === 201 && (await report(ANSWER.reply)).status === 404, "and only once");
    const notice = await prisma.notification.findFirst({ where: { userId: ids.admin, title: { contains: "reported" } } });
    ok(notice && notice.message.includes(ANSWER.reply) && !notice.message.includes("9876543210") && !notice.isBroadcast, "the admin gets a private notice", notice);

    claude.respond = () => says({ ...ANSWER, reply: "Ek aur jawab" });
    await ask("report me");
    await prisma.$executeRawUnsafe(`ALTER TABLE notifications RENAME TO notifications_away`);
    const lost = await report("Ek aur jawab").finally(() => prisma.$executeRawUnsafe(`ALTER TABLE notifications_away RENAME TO notifications`));
    ok(lost.status === 500 && (await report("Ek aur jawab")).status === 201, "a report that couldn't be saved can be sent again", lost);

    // ---- The admin's description draft
    const facts = { name: "ACC Gold", brand: "ACC", category: "Cement", type: "PPC Cement", grade: "PPC" };
    const draft = (token, body = facts) => req("POST", "/assistant/description", { token, body });
    claude.respond = () => says({ missing: "", description: "A PPC cement  for\nplaster." });
    const written = await draft(admin);
    ok(written.status === 200 && written.body.description === "A PPC cement for plaster." && written.body.missing === "", "the admin gets a draft", written);
    ok(/Name: ACC Gold\nBrand: ACC\nCategory: Cement/.test(sent().body.messages[0].content) && sent().body.system.length === 1 && !/Varanasi/.test(sent().body.system[0].text), "made from the facts only", sent().body.messages);
    const vendor = await login("9000000001", "vendorA123");
    ok((await draft(undefined)).status === 401 && (await draft(customer)).status === 403 && (await draft(vendor)).status === 403, "nobody else does");
    ok((await draft(admin, { name: "ACC Gold" })).status === 400, "without facts there is no draft");
  } finally {
    await claude.close();
    await prisma.$disconnect();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
