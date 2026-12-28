// "Ask BuildCity": the customer writes, or photographs a list, and gets a short answer with today's prices.
// It only reads: the public catalogue goes in and one JSON object comes out. It has no access to customers, orders or carts,
// and nothing anybody writes is saved or logged. Without ANTHROPIC_API_KEY the site doesn't show it.
const crypto = require("crypto");
const express = require("express");
const { requireAuth, optionalAuth, requireRole } = require("../middleware/auth");
const { assistantReportLimiter } = require("../limits");
const { createAllowance } = require("./allowance");
const { ANSWER_SCHEMA, readAnswer } = require("./answer");
const { createClaude } = require("./claude");
const { readConversation, toMessages, withoutPrivate } = require("./conversation");
const { DESCRIPTION_INSTRUCTIONS, INSTRUCTIONS } = require("./instructions");
const { priceList } = require("./priceList");

const PATH = "/api/v1/assistant";
const DEFAULT_MODEL = "claude-opus-5-6";
const DEFAULT_DAILY_TOKENS = 2000000;

const TEXT_CALL = { effort: "low", maxTokens: 4000, timeoutMs: 40000, totalMs: 55000 };
// Handwriting takes a closer look
const PHOTO_CALL = { effort: "medium", maxTokens: 7000, timeoutMs: 70000, totalMs: 90000 };

// An admin writes the descriptions of many products one after another
const DRAFTS = { kind: "drafts", perHour: 60, perDay: 300 };

const NOT_OPEN = "The assistant isn't open yet. Please call or WhatsApp us.";
const REFUSED = "Is sawaal mein hum madad nahi kar sakte. We can help with building materials, prices and orders.";
const PROBLEMS = {
  busy: [503, "Many people are asking right now. Please try again in a minute."],
  failed: [502, "The answer didn't come through. Please try again."],
  too_long: [422, "That is too much for one answer. Please send a shorter list."],
};

const FACTS = { name: "Name", brand: "Brand", category: "Category", subCategory: "Sub-category", type: "Type", grade: "Grade", unit: "Sold by", sizes: "Sizes" };
const DESCRIPTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["missing", "description"],
  properties: { missing: { type: "string" }, description: { type: "string" } },
};
const MAX_GIVEN = 3000;
const fingerprint = (text) => crypto.createHash("sha256").update(text).digest("base64");
const oneLine = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

// Kept by the AI service for a few minutes, so the next question doesn't pay for the same text again
const kept = (text) => ({ type: "text", text, cache_control: { type: "ephemeral" } });

function createAssistant({ env = process.env, log = console } = {}) {
  const apiKey = String(env.ANTHROPIC_API_KEY || "").trim();
  const model = String(env.ASSISTANT_MODEL || "").trim() || DEFAULT_MODEL;
  const dailyTokens = Number(env.ASSISTANT_DAILY_TOKENS) > 0 ? Number(env.ASSISTANT_DAILY_TOKENS) : DEFAULT_DAILY_TOKENS;
  const isOn = Boolean(apiKey);
  const askClaude = isOn ? createClaude({ apiKey, model, log }) : null;
  const allowance = createAllowance({ dailyTokens, log });

  // Fingerprints of the latest answers: only an answer that was given can be reported, and only once
  const given = new Set();
  const give = (res, answer) => {
    given.add(fingerprint(answer.reply));
    if (given.size > MAX_GIVEN) given.delete(given.values().next().value);
    return res.json({ answer });
  };

  async function ask(res, kind, turn, { totalMs, ...call }) {
    const left = new AbortController();
    const startedAt = Date.now();
    const leave = () => left.abort();
    res.on("close", leave);
    try {
      const answer = await askClaude({ ...call, signal: AbortSignal.any([left.signal, AbortSignal.timeout(totalMs)]) });
      turn.finish(answer.usage);
      const u = answer.usage || {};
      log.log(`[assistant] ${kind} ${answer.problem || "ok"} ${Date.now() - startedAt} ms, tokens: ${u.input_tokens || 0} new, ${u.cache_creation_input_tokens || 0} kept for later, ${u.cache_read_input_tokens || 0} read again, ${u.output_tokens || 0} written`);
      return answer;
    } finally {
      turn.finish(null);
      res.off("close", leave);
    }
  }

  function routes({ prisma, publicCatalog, walletSettings }) {
    const router = express.Router();
    router.use((req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      return isOn ? next() : res.status(503).json({ error: NOT_OPEN });
    });

    router.post("/", optionalAuth, async (req, res) => {
      try {
        const conversation = readConversation(req.body);
        if (conversation.error) return res.status(400).json({ error: conversation.error });
        const [catalogue, wallet] = await Promise.all([publicCatalog.get().then(({ body }) => JSON.parse(body)), walletSettings()]);
        const prices = priceList({ catalogue, regionId: req.body.regionId, wallet, said: conversation.said });
        if (!prices) return res.status(400).json({ error: "Choose your delivery district first." });

        const turn = allowance.start({ userId: req.auth?.userId, ip: String(req.ip) });
        if (turn.refused) return res.status(429).json(turn.refused);
        const { value, problem } = await ask(res, conversation.photo ? "photo" : "question", turn, {
          ...(conversation.photo ? PHOTO_CALL : TEXT_CALL),
          system: [kept(INSTRUCTIONS), kept(prices.text), ...(prices.more ? [{ type: "text", text: `More products that may fit the question:\n${prices.more}` }] : [])],
          messages: toMessages(conversation, prices.codeOf),
          schema: ANSWER_SCHEMA,
        });
        if (problem === "refused") return give(res, readAnswer({ reply: REFUSED, show: "contact" }, () => null));
        const answer = problem ? null : readAnswer(value, prices.idOf);
        if (!answer) {
          const [status, error] = PROBLEMS[problem] || PROBLEMS.failed;
          return res.status(status).json({ error });
        }
        return give(res, answer);
      } catch (err) {
        log.error("[assistant] question failed:", err?.message || err);
        return res.status(502).json({ error: PROBLEMS.failed[1] });
      }
    });

    // The customer says an answer is wrong or not all right: every admin gets a notice with both texts
    router.post("/report", optionalAuth, assistantReportLimiter, async (req, res) => {
      const reply = typeof req.body?.reply === "string" ? req.body.reply : "";
      const mark = fingerprint(reply);
      // Taken out at once, so that two taps don't send it twice; put back when it couldn't be saved
      if (!given.delete(mark)) return res.status(404).json({ error: "This answer can't be reported any more. Please call or WhatsApp us." });
      const question = withoutPrivate(oneLine(req.body.question, 300));
      try {
        const admins = await prisma.user.findMany({ where: { role: "ADMIN", status: { not: "DELETED" } }, select: { id: true } });
        await prisma.notification.createMany({
          data: admins.map(({ id }) => ({ userId: id, title: "An answer of the assistant was reported", message: `Asked: ${question || "(a photo)"}\nAnswer: ${oneLine(reply, 600) || "(only a list)"}` })),
        });
        return res.status(201).json({ success: true });
      } catch (err) {
        given.add(mark);
        log.error("[assistant] report failed:", err?.message || err);
        return res.status(500).json({ error: "This couldn't be sent. Please try again." });
      }
    });

    // A first draft for the admin's product form. The admin reads it and saves it, or doesn't.
    router.post("/description", requireAuth, requireRole("ADMIN"), async (req, res) => {
      const facts = Object.entries(FACTS).map(([key, label]) => [label, oneLine(req.body?.[key], 200)]).filter(([, value]) => value);
      if (!oneLine(req.body?.name, 200) || facts.length < 3) return res.status(400).json({ error: "Enter the name, the category and the brand first." });
      const turn = allowance.start({ userId: req.auth.userId }, DRAFTS);
      if (turn.refused) return res.status(429).json(turn.refused);
      try {
        const { value, problem } = await ask(res, "description", turn, {
          ...TEXT_CALL,
          system: [{ type: "text", text: DESCRIPTION_INSTRUCTIONS }],
          messages: [{ role: "user", content: facts.map(([label, fact]) => `${label}: ${fact}`).join("\n") }],
          schema: DESCRIPTION_SCHEMA,
        });
        if (problem) {
          const [status, error] = PROBLEMS[problem] || PROBLEMS.failed;
          return res.status(status).json({ error });
        }
        return res.json({ description: oneLine(value?.description, 900), missing: oneLine(value?.missing, 300) });
      } catch (err) {
        log.error("[assistant] description failed:", err?.message || err);
        return res.status(502).json({ error: PROBLEMS.failed[1] });
      }
    });

    return router;
  }

  return { isOn, routes, model };
}

module.exports = { ASSISTANT_PATH: PATH, createAssistant };
