// Keeps one complete copy of the public catalogue in memory, already turned into JSON.
// build() must throw when any part fails: a partial catalogue is never kept or served.
const DAY_MS = 24 * 60 * 60 * 1000;

function createCatalogCache({ build, ttlMs, timeoutMs = 10000, retryMs = 5000, maxStaleMs = DAY_MS, now = Date.now, log = console }) {
  let version = 0; // goes up on every catalogue change
  let good = null; // { body, version, expiresAt, builtAt }
  let inflight = null; // { version, promise }
  let failed = null; // { version, at }

  function startBuild() {
    const mine = version;
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`catalogue build took longer than ${timeoutMs} ms`)), timeoutMs);
    });
    const promise = Promise.race([build(), timeout])
      .then((data) => {
        const body = JSON.stringify(data, (key, value) => (key === "password" ? undefined : value));
        // A slow build must not replace a newer copy; one from before a change is only good as a fallback
        if (!good || mine >= good.version) good = { body, version: mine, expiresAt: now() + ttlMs(data), builtAt: now() };
        failed = null;
        return body;
      })
      .catch((err) => {
        failed = { version: mine, at: now() };
        log.error("[catalogue] build failed:", (err && err.message) || err);
        throw err;
      })
      .finally(() => {
        clearTimeout(timer);
        if (inflight && inflight.promise === promise) inflight = null;
      });
    inflight = { version: mine, promise };
    return promise;
  }

  // Resolves to { body, state: HIT | MISS | STALE }; rejects when there is nothing complete to serve
  async function get() {
    if (good && good.version === version && now() < good.expiresAt) return { body: good.body, state: "HIT" };
    const usable = () => good && now() - good.builtAt < maxStaleMs;
    // Just failed: don't let every visitor start the same failing queries again
    if (failed && failed.version === version && now() - failed.at < retryMs && usable()) return { body: good.body, state: "STALE" };
    try {
      // Everyone waiting shares one build, but never one that started before the latest change
      const body = await (inflight && inflight.version === version ? inflight.promise : startBuild());
      return { body, state: "MISS" };
    } catch (err) {
      if (usable()) return { body: good.body, state: "STALE" };
      throw err;
    }
  }

  return { get, invalidate: () => { version++; } };
}

module.exports = { createCatalogCache };
