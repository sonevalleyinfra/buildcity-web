// Stands in for the AI service in tests: no key, no cost, and every answer is chosen by the test.
const http = require("http");

const USAGE = { input_tokens: 300, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 6000 };

/** The reply of the service with this object as its answer */
const says = (value, { stop = "end_turn", usage = USAGE } = {}) => ({
  status: 200,
  body: { id: "msg_test", type: "message", role: "assistant", model: "claude-opus-5-6", content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }], stop_reason: stop, stop_sequence: null, usage },
});
const fails = (status, type) => ({ status, body: { type: "error", error: { type, message: `stand-in ${type}` } } });

/** respond(body) gives { status, body, waitMs? } for each request; requests keeps what was sent */
function startStandIn(port, respond) {
  const requests = [];
  const standIn = { requests, respond };
  const server = http.createServer((req, res) => {
    let text = "";
    req.on("data", (chunk) => { text += chunk; });
    req.on("end", async () => {
      const body = JSON.parse(text || "{}");
      const seen = { path: req.url, headers: req.headers, body, closed: false };
      requests.push(seen);
      res.on("close", () => { seen.closed = !res.writableFinished; });
      const answer = await standIn.respond(body, requests.length);
      if (answer.waitMs) await new Promise((r) => setTimeout(r, answer.waitMs));
      res.writeHead(answer.status, { "Content-Type": "application/json", "request-id": "req_test" });
      res.end(JSON.stringify(answer.body));
    });
  });
  standIn.close = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(standIn)));
}

module.exports = { fails, says, startStandIn };
