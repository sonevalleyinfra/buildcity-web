// Boots the API against a LOCAL test database, then runs the security + smoke suites.
// Usage: DATABASE_URL=postgresql://postgres@localhost:5432/buildcity_test npm run test:security
const { spawn, execFileSync } = require("child_process");
const path = require("path");

const dbUrl = process.env.DATABASE_URL || "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(dbUrl)) {
  console.error("Refusing to run: tests TRUNCATE tables, so DATABASE_URL must point at a localhost database.");
  process.exit(1);
}

const port = process.env.TEST_PORT || "5055";
const env = {
  ...process.env,
  DIRECT_URL: process.env.DIRECT_URL || dbUrl,
  JWT_SECRET: process.env.JWT_SECRET || "local-test-secret-local-test-secret-000",
  PORT: port,
  TEST_PORT: port,
  SMS_USERNAME: "test",
  SMS_APIKEY: "test",
  SMS_RELAY_SECRET: "",
  NODE_ENV: "test",
  APP_ENV: "test",
  // The suites place many orders for the same customers; launch.test.js checks the second one
  CHECKOUT_HOURLY_MAX: "1000",
  MAX_WAITING_ORDERS: "200",
  // staffnotices.test.js: several products in a row make one message after this many ms instead of two minutes
  NOTICE_QUIET_MS: "250",
  // assistant.test.js answers in place of the AI service on the next port
  ANTHROPIC_API_KEY: "test",
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${Number(port) + 1}`,
};
const root = path.join(__dirname, "..");

execFileSync("npx", ["prisma", "db", "push", "--skip-generate"], { cwd: root, env, stdio: "ignore" });

const server = spawn("node", ["src/index.js"], { cwd: root, env, stdio: ["ignore", "ignore", "inherit"] });

async function waitForHealth() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://localhost:${port}/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Server did not start");
}

(async () => {
  let failed = false;
  try {
    await waitForHealth();
    for (const suite of ["drscope.test.js", "security.test.js", "smoke.test.js", "sharepreview.test.js", "pagination.test.js", "tmt.test.js", "loose.test.js", "marts.test.js", "packs.test.js", "paint.test.js", "paintcolours.test.js", "stock.test.js", "orders.test.js", "admin.test.js", "appenv.test.js", "sandbox.test.js", "otpschema.test.js", "staffschema.test.js", "notificationschema.test.js", "addressschema.test.js", "launch-units.test.js", "launch.test.js", "onboarding.test.js", "staffnotices.test.js", "lateorders.test.js", "assistant-units.test.js", "assistant.test.js"]) {
      console.log(`\n=== ${suite} ===`);
      try {
        execFileSync("node", [path.join(__dirname, suite)], { env, stdio: "inherit" });
      } catch {
        failed = true;
      }
    }
  } finally {
    server.kill("SIGTERM");
  }
  process.exit(failed ? 1 : 0);
})();
