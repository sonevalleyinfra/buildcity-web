// An addition or removal must happen once, even when its answer gets lost and the app sends the request again (src/config/authFetch.js
// tries a second address, or the person taps again). The app marks both with the same X-Request-Id; the second one waits
// for the first and gets the same answer. Kept in memory: a repeat comes within minutes, and there is one API process.
const KEEP_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 2000;
const ID = /^[\w-]{16,64}$/;

function createRepeatGuard({ now = Date.now, waitMs = 30000 } = {}) {
  const seen = new Map(); // key -> { at, done, answer, finish }

  return function repeatGuard(req, res, next) {
    const id = req.get("X-Request-Id");
    if ((req.method !== "POST" && req.method !== "DELETE") || !id || !ID.test(id)) return next();
    const key = [id, req.method, req.path, req.get("Authorization") || ""].join("|");

    const first = seen.get(key);
    if (first && now() - first.at < KEEP_MS) {
      const timeout = new Promise((resolve) => setTimeout(resolve, waitMs, null).unref());
      return Promise.race([first.answer, timeout]).then((answer) => {
        if (!answer) return res.status(503).json({ error: "Your last request is still being processed. Please check before trying again." });
        // repeated: lets the screen say that nothing was added this time
        return res.status(answer.status).json({ ...answer.body, repeated: true });
      });
    }

    for (const [old, entry] of seen) {
      if (now() - entry.at < KEEP_MS && seen.size < MAX_ENTRIES) break;
      seen.delete(old);
    }
    const entry = { at: now() };
    entry.answer = new Promise((resolve) => { entry.finish = resolve; });
    seen.set(key, entry);
    // The handler answers with res.json even when the connection is already gone.
    // A server error is not kept: nothing was saved, so trying again must really try again.
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 500) seen.delete(key);
      entry.finish({ status: res.statusCode, body });
      return json(body);
    };
    return next();
  };
}

module.exports = { createRepeatGuard };
