const https = require("https");
const http = require("http");
const appEnv = require("./appEnv");
const outbox = require("./outbox");

/**
 * BuildCity Aradhya Technologies SMS Gateway Module (High-Speed Direct Gateway with KeepAlive Pool)
 */
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 50, timeout: 5000 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 50, timeout: 5000 });
// Used only when the provider's certificate can't be verified: still better than sending the key over plain HTTP
const uncheckedHttpsAgent = new https.Agent({ keepAlive: true, maxSockets: 50, timeout: 5000, rejectUnauthorized: false });

// After HTTPS could not connect, go straight to the other routes for a while instead of making every customer wait
const HTTPS_RETRY_MS = 10 * 60 * 1000;
let httpsDownUntil = 0;

const FAILED_STATUS = ["error", "fail", "failed", "failure", "false", "rejected", "invalid"];
const GOOD_STATUS = ["success", "ok", "true", "sent", "submitted", "queued", "accepted"];
const ERROR_WORDS = /error|invalid|wrong|fail|insufficient|low balance|no balance|not enough|unauthori[sz]ed|denied|reject|expired|blocked|not (?:found|allowed|match|matched|approved|registered|valid|active)|missing|<html|<!doctype/i;

// What the gateway really said. The provider answers HTTP 200 for errors too, so the body decides.
function readReply(status, body) {
  const text = String(body || "").trim();
  if (!(status >= 200 && status < 300)) return { ok: false, error: `HTTP ${status}: ${text}` };
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (Array.isArray(data)) data = data[0];
  if (data && typeof data === "object") {
    const said = String(data.status ?? data.success ?? "").trim().toLowerCase();
    if (FAILED_STATUS.includes(said) || data.success === false || data.success === 0 || data.error) return { ok: false, error: text };
    if (GOOD_STATUS.includes(said)) return { ok: true };
  }
  // A reply of a shape we do not know
  return ERROR_WORDS.test(text) && !/\bsuccess/i.test(text) ? { ok: false, error: text } : { ok: true };
}

// Tries each route in order until one is accepted. hide() removes the OTP, the key and the number from log lines.
async function sendByRoutes(routes, hide, log = console) {
  let lastError = "no route available";
  for (const { name, send } of routes) {
    try {
      const { status, body } = await send();
      const reply = readReply(status, body);
      if (reply.ok) {
        log.log(`[SMS] accepted by the gateway (${name})`);
        return { success: true, status, route: name, gateway: "AradhyaSMS" };
      }
      lastError = hide(reply.error).replace(/\s+/g, " ").slice(0, 300);
    } catch (err) {
      lastError = hide(String((err && err.message) || err)).slice(0, 300);
    }
    log.error(`[SMS] ${name} failed: ${lastError}`);
  }
  log.error(`[SMS ALERT] OTP NOT DELIVERED, every route failed. Last error: ${lastError}`);
  return { success: false, error: lastError, gateway: "AradhyaSMS" };
}

// Replaces each secret, plain or URL-encoded
function hider(secrets) {
  const values = secrets.filter(Boolean).flatMap((s) => [String(s), encodeURIComponent(s)]);
  return (text) => values.reduce((out, value) => out.split(value).join("***"), String(text));
}

// Gateway credentials must come from the environment only (never commit them to source).
// Off-production SMS always goes to the outbox, so credentials are not needed there: only warn in production.
// (isProduction() is not settled at module load; the APP_ENV string is.)
if (process.env.APP_ENV === "production" && (!(process.env.SMS_USERNAME || process.env.ARADHYA_SMS_USERNAME) || !(process.env.SMS_APIKEY || process.env.ARADHYA_SMS_APIKEY))) {
  console.warn("⚠️ SMS_USERNAME / SMS_APIKEY are not set. OTP SMS delivery is disabled until they are configured.");
}

async function sendRealSMSOTP(phone, otpCode) {
  const cleanMobile = (phone || "").toString().trim().replace(/\D/g, "").slice(-10);

  // Fail closed: anything that is not production (APP_ENV=production AND DB marker production) never
  // reaches a gateway or relay, whatever credentials are set. Runs before any network call.
  if (!appEnv.isProduction()) {
    outbox.record("sms", { to: cleanMobile, otp: String(otpCode) });
    return { success: true, sandbox: true, gateway: "sandbox" };
  }

  const currentUsername = (process.env.SMS_USERNAME || process.env.ARADHYA_SMS_USERNAME || "").trim();
  const currentApikey = (process.env.SMS_APIKEY || process.env.ARADHYA_SMS_APIKEY || "").trim();
  if (!currentUsername || !currentApikey) {
    console.error("[SMS] Gateway credentials missing (SMS_USERNAME / SMS_APIKEY). OTP not sent.");
    return { success: false, error: "SMS gateway not configured", gateway: "AradhyaSMS" };
  }
  const sender = (process.env.SMS_SENDER || process.env.ARADHYA_SMS_SENDER || "SNVLY").trim();
  const templateId = (process.env.SMS_TEMPLATE_ID || process.env.ARADHYA_SMS_TEMPLATE_ID || "1707175298595096991").trim();
  const peid = (process.env.SMS_PEID || process.env.ARADHYA_SMS_PE_ID || "1701175266640135857").trim();
  const route = (process.env.SMS_ROUTE || process.env.ARADHYA_SMS_ROUTE || "TRANS").trim().toUpperCase();

  const message = `Dear user, Thankyou for visiting Sonevalley. Your OTP for login is ${otpCode}. Please do not share this OTP with anyone.\nRegards SNVLY`;

  const queryParams = [
    `username=${encodeURIComponent(currentUsername)}`,
    `apikey=${encodeURIComponent(currentApikey)}`,
    `apirequest=Text`,
    `sender=${encodeURIComponent(sender)}`,
    `mobile=${encodeURIComponent(cleanMobile)}`,
    `message=${encodeURIComponent(message)}`,
    `route=${encodeURIComponent(route)}`,
    `TemplateID=${encodeURIComponent(templateId)}`,
    `peid=${encodeURIComponent(peid)}`,
    `format=JSON`,
  ].join("&");

  const path = `/sms-panel/api/http/index.php?${queryParams}`;

  // One direct request to the gateway, with a time limit on the whole exchange
  const direct = (client, agent) => new Promise((resolve, reject) => {
    const req = client.request(
      {
        hostname: "sms.aradhyatechnologies.in",
        port: client === https ? 443 : 80,
        path,
        method: "GET",
        agent,
        headers: { "User-Agent": "BuildCity-Core/2.0", "Accept": "*/*", "Connection": "keep-alive" },
      },
      (res) => {
        let body = "";
        res.on("data", (c) => { body += c; });
        res.on("end", () => { clearTimeout(timer); resolve({ status: res.statusCode, body }); });
        res.on("error", fail);
      }
    );
    const fail = (err) => { clearTimeout(timer); reject(err); };
    const timer = setTimeout(() => { req.destroy(); fail(new Error("gateway timeout")); }, 4500);
    req.on("error", fail);
    req.end();
  });

  const viaHttps = async () => {
    try {
      return await direct(https, httpsAgent);
    } catch (err) {
      if (/CERT|SIGNATURE|ALTNAME|SELF_SIGNED|ISSUER/i.test(String(err.code || ""))) {
        console.warn(`[SMS] the gateway's HTTPS certificate could not be verified (${err.code})`);
        return direct(https, uncheckedHttpsAgent);
      }
      httpsDownUntil = Date.now() + HTTPS_RETRY_MS;
      throw err;
    }
  };

  const viaRelay = async () => {
    const res = await fetch(`https://buildcity-web-part-2.vercel.app/api/sms?${queryParams}`, {
      method: "GET",
      headers: {
        "User-Agent": "BuildCity-Core/2.0",
        "Accept": "*/*",
        ...(process.env.SMS_RELAY_SECRET ? { "x-relay-secret": process.env.SMS_RELAY_SECRET } : {}),
      },
      signal: AbortSignal.timeout(6000),
    });
    return { status: res.status, body: await res.text() };
  };

  return sendByRoutes(
    [
      ...(Date.now() >= httpsDownUntil ? [{ name: "direct HTTPS", send: viaHttps }] : []),
      { name: "direct HTTP", send: () => direct(http, httpAgent) },
      { name: "relay", send: viaRelay },
    ],
    hider([otpCode, currentApikey, currentUsername, cleanMobile])
  );
}

module.exports = { sendRealSMSOTP, readReply, sendByRoutes, hider };
