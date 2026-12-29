// One question to Claude, one JSON object back. No tools and no loop: the AI service only reads what is sent here.
const { default: Anthropic } = require("@anthropic-ai/sdk");

// A second Claude model answers when this one's safety check stops a harmless question. Haiku has none.
const SECOND_MODEL = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

const KEYS = ["input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"];
const addUp = (a, b) => Object.fromEntries(KEYS.map((key) => [key, (Number(a?.[key]) || 0) + (Number(b?.[key]) || 0)]));

// A question that was stopped or took too long comes back without usage, but the work done until then is billed. Counted
// rather too high than too low: letters as tokens (Hindi needs more of them), and output for all the time it ran.
const PHOTO_TOKENS = 1600;
const LETTERS_PER_TOKEN = 2.5;
const TOKENS_PER_SECOND = 100;
function estimate({ system, messages, maxTokens, timeoutMs }, ms) {
  let photos = 0;
  const letters = JSON.stringify([system, messages], (key, value) => {
    if (value?.type !== "image") return value;
    photos += 1;
    return "";
  }).length;
  const tries = ms > timeoutMs ? 2 : 1; // the client sends it once more after a time limit
  return {
    input_tokens: tries * (Math.ceil(letters / LETTERS_PER_TOKEN) + photos * PHOTO_TOKENS),
    output_tokens: Math.min(tries * maxTokens, Math.ceil((ms / 1000) * TOKENS_PER_SECOND)),
  };
}

/** ask(...) resolves to { value } or { problem: "refused" | "too_long" | "busy" | "failed" }, always with usage. It never throws. */
function createClaude({ apiKey, model, log = console }) {
  const client = new Anthropic({ apiKey, maxRetries: 1, logLevel: "off" });
  const fallback = /haiku/.test(model) ? {} : SECOND_MODEL;

  return async function ask({ system, messages, schema, effort = "low", maxTokens, timeoutMs, signal }) {
    let usage = null;
    // The answer didn't fit the format: sending the same again can work
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      let message;
      if (signal?.aborted) return { problem: "failed", usage };
      const sentAt = Date.now();
      try {
        message = await client.beta.messages.create(
          { model, max_tokens: maxTokens, system, messages, output_config: { effort, format: { type: "json_schema", schema } }, ...fallback },
          { timeout: timeoutMs, signal },
        );
      } catch (err) {
        if (signal?.aborted || err instanceof Anthropic.APIConnectionTimeoutError) {
          usage = addUp(usage, estimate({ system, messages, maxTokens, timeoutMs }, Date.now() - sentAt));
          if (signal?.aborted) return { problem: "failed", usage };
        }
        // The message names what is wrong with the key, the credit or the request, never what the customer wrote
        log.error(`[assistant] ${err?.name || "Error"} ${err?.status || ""} ${err?.requestID || ""} ${String(err?.message || err).replace(/\s+/g, " ").slice(0, 300)}`);
        return { problem: err instanceof Anthropic.RateLimitError || err?.status === 529 ? "busy" : "failed", usage };
      }
      usage = addUp(usage, message.usage);
      if (message.stop_reason === "refusal") return { problem: "refused", usage };
      if (message.stop_reason === "max_tokens") return { problem: "too_long", usage };
      if (message.stop_reason === "end_turn") {
        try {
          return { value: JSON.parse(message.content.filter((block) => block.type === "text").at(-1).text), usage };
        } catch {}
      }
      log.warn(`[assistant] no usable answer (${message.stop_reason}), attempt ${attempt}`);
    }
    return { problem: "failed", usage };
  };
}

module.exports = { createClaude, estimate };
