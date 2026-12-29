// How much the assistant may be used. Kept in memory: there is one API process, and a restart only makes it more generous.
// The day's budget counts tokens at the price of a new input token, so it is a ceiling for the bill, whoever asks.
const { indiaToday } = require("../coupons");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_KEYS = 20000;

// Output costs five times as much as input, keeping a text for later 1.25 times, reading it again a twentieth
const weigh = (usage) =>
  (Number(usage?.input_tokens) || 0) + 1.25 * (Number(usage?.cache_creation_input_tokens) || 0) + 0.05 * (Number(usage?.cache_read_input_tokens) || 0) + 5 * (Number(usage?.output_tokens) || 0);

const BUSY = "Many people are asking right now. Please try again in a minute.";
const LOG_IN = "Log in to keep asking.";
const ENOUGH = "You have asked a lot of questions. Please try again later, or call us.";
const CLOSED = "The assistant has answered all it can today. Please call or WhatsApp us, or try again tomorrow.";

function createAllowance({ dailyTokens, perHour = 20, perDay = 60, visitorsPerHour = 600, visitorShare = 0.25, atOnce = 8, now = Date.now, log = console }) {
  const asked = new Map(); // who -> when, newest last
  let day = "";
  let spent = 0;
  let spentByVisitors = 0;
  let running = 0;
  let warned = false;

  function newDay() {
    const today = indiaToday(now());
    if (today === day) return;
    day = today;
    spent = 0;
    spentByVisitors = 0;
    warned = false;
  }

  /**
   * who: { userId } or { ip } for a visitor, whose address is often shared by many people: the website
   * passes all its visitors on from a few addresses, so that limit is high and visitorShare is the real one. most: other limits for this
   * kind of question, counted apart, such as the drafts an admin asks for; the day's budget is the same for all.
   * Returns { refused: { error, login } }, or { finish(usage) } to call once the question is answered or has failed.
   * A question the AI service did no work for (no usage) doesn't count.
   */
  function start({ userId = null, ip = "" }, most = { kind: "user", perHour, perDay }) {
    newDay();
    if (spent >= dailyTokens) {
      if (!warned) log.error(`[assistant] today's budget of ${dailyTokens} tokens is used up: the assistant is closed until midnight (ASSISTANT_DAILY_TOKENS)`);
      warned = true;
      return { refused: { error: CLOSED, login: false } };
    }
    if (running >= atOnce) return { refused: { error: BUSY, login: false } };
    const key = userId ? `${most.kind}:${userId}` : `ip:${ip}`;
    const times = (asked.get(key) || []).filter((at) => now() - at < DAY_MS);
    const lastHour = times.filter((at) => now() - at < HOUR_MS).length;
    if (userId ? lastHour >= most.perHour || times.length >= most.perDay : lastHour >= visitorsPerHour || spentByVisitors >= dailyTokens * visitorShare) {
      return { refused: userId ? { error: ENOUGH, login: false } : { error: LOG_IN, login: true } };
    }
    const at = now();
    asked.delete(key);
    asked.set(key, [...times, at]);
    if (asked.size > MAX_KEYS) asked.delete(asked.keys().next().value);
    running += 1;
    let done = false;
    return {
      finish(usage) {
        if (done) return;
        done = true;
        running -= 1;
        if (!usage) {
          const kept = asked.get(key) || [];
          const i = kept.indexOf(at);
          asked.set(key, kept.filter((_, j) => j !== i));
          return;
        }
        newDay();
        const cost = weigh(usage);
        spent += cost;
        if (!userId) spentByVisitors += cost;
      },
    };
  }

  return { start };
}

module.exports = { createAllowance, weigh };
