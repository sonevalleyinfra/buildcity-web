// Checking a password takes this server's one thread about a tenth of a second, and every customer is served by the
// same thread. So only a few are checked at the same time; the rest wait their turn, and beyond that are turned away.
function fewAtOnce({ atOnce, waiting }) {
  let running = 0;
  const line = [];
  /** Runs work() when it is its turn. Returns { busy: true } when too many are waiting, else { value }. */
  return async function run(work) {
    if (running < atOnce) running += 1;
    else if (line.length < waiting) await new Promise((go) => line.push(go)); // takes over the place of the one that ended
    else return { busy: true };
    try {
      return { value: await work() };
    } finally {
      const go = line.shift();
      if (go) go();
      else running -= 1;
    }
  };
}

module.exports = { fewAtOnce };
