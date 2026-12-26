// Database check behind /health. The answer comes within timeoutMs even when the database hangs, is reused for
// cacheMs, and all callers share one query, so probes can't use up the connection pool.
function createHealthCheck(ping, { timeoutMs = 3000, cacheMs = 5000, giveUpMs = 30000, now = Date.now } = {}) {
  let last = null; // { at, ok, error }
  let query = null; // { at, promise }

  return async function check() {
    if (last && now() - last.at < cacheMs) return last;
    // A query that hangs is waited on again rather than repeated, until giveUpMs
    if (!query || now() - query.at > giveUpMs) {
      const mine = { at: now() };
      mine.promise = Promise.resolve()
        .then(ping)
        .then(() => ({ ok: true, error: null }), (err) => ({ ok: false, error: (err && err.message) || String(err) }))
        .finally(() => { if (query === mine) query = null; });
      query = mine;
    }
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, error: `no answer from the database in ${timeoutMs} ms` }), timeoutMs);
    });
    const result = await Promise.race([query.promise, timeout]);
    clearTimeout(timer);
    last = { at: now(), ...result };
    return last;
  };
}

module.exports = { createHealthCheck };
