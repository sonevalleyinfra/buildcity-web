// What WhatsApp and others show of a product's link (src/sharePreview.js): photo and name of a product on sale, and the
// general card for anything else. Names come from shops, so nothing in them may become part of the page.
const path = require("path");
const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { productPreview } = require("../src/sharePreview");
const prisma = new PrismaClient();
const BASE = `http://localhost:${process.env.TEST_PORT || 5055}/api/v1`;
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
const GENERAL_PHOTO = "https://www.buildcity.in/share.jpg";
const CLOUD = "https://res.cloudinary.com/demo/image/upload";

(async () => {
  const photo = (imageUrl, masterProduct) => productPreview({ name: "Prism OPC 43", imageUrl, masterProduct }).photo;
  const wide = `${CLOUD}/c_pad,b_auto:border,w_1200,h_630,f_jpg,q_auto`;
  ok(photo(`${CLOUD}/v17/prism.jpg`) === `${wide}/v17/prism.jpg` && photo(`${CLOUD}/one.jpg, ${CLOUD}/two.jpg`) === `${wide}/one.jpg`, "the first photo, in the shape of a preview");
  ok(photo("", { imageUrl: `${CLOUD}/v1/master.png` }) === `${wide}/v1/master.png`, "without a photo of its own: the one of the product list");
  ok([undefined, "", "x", "http://example.com/a.jpg", "javascript:alert(1)", `${CLOUD}/a b.jpg`].every((url) => photo(url) === GENERAL_PHOTO), "any other address: the general picture");

  const ids = JSON.parse(execFileSync("node", [path.join(__dirname, "fixture.js")]).toString().trim().split("\n").pop());
  const post = (p, method, body, token) => fetch(BASE + p, { method, headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) }).then((r) => r.json());
  const [phone, password] = ["9999999999", "admin123"]; // the admin of fixture.js
  const { token } = await post("/auth/vendor/login", "POST", { phone, password });
  const name = `Cement "43" & <script>alert('x')</script>`;
  await prisma.vendorProduct.update({ where: { id: ids.la }, data: { name, imageUrl: `${CLOUD}/v17/prism.jpg` } });
  await post(`/vendor/listings/${ids.lb}`, "PATCH", { price: 415 }, token); // the catalogue is read again

  const look = async (id) => {
    const res = await fetch(`${BASE}/share/product/${id}`);
    const html = await res.text();
    return { status: res.status, headers: res.headers, html, tag: (property) => html.match(new RegExp(`<meta property="${property}" content="([^"]*)">`))?.[1] };
  };
  const shown = await look(ids.la);
  const typed = shown.tag("og:title")?.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code));
  ok(shown.status === 200 && shown.headers.get("content-type").startsWith("text/html") && typed === name && shown.tag("og:image") === `${wide.replace(/=/g, "&#61;")}/v17/prism.jpg`, "a product on sale: its name and photo", shown.html);
  ok(!/<script|<img|alert\('/i.test(shown.html) && (shown.html.match(/</g) || []).length === (await look("nothing")).html.match(/</g).length, "a name can't add anything to the page", shown.html);
  ok(shown.tag("og:description") === "See today&#39;s price on BuildCity. Same-day delivery in Varanasi." && !shown.html.includes("₹") && !shown.html.includes("400"), "it says where, and no price", shown.tag("og:description"));
  ok(shown.headers.get("cache-control") === "no-store" && shown.headers.get("content-security-policy") === "default-src 'none'", "never kept for others, and it can't load anything");

  for (const [id, what] of [[ids.laPending, "a product that waits for review"], ["nothing", "an unknown product"], ["%2e%2e%2f", "a strange address"]]) {
    const other = await look(id);
    ok(other.status === 200 && other.tag("og:image") === GENERAL_PHOTO && other.tag("og:title").startsWith("BuildCity") && !other.html.includes("Steel Rod"), `${what}: the general card`, other.html);
  }
  const page = require("fs").readFileSync(path.join(__dirname, "../../index.html"), "utf8");
  const general = await look("nothing");
  ok(["og:title", "og:description", "og:image"].every((p) => page.includes(`property="${p}" content="${general.tag(p)}"`)), "the general card says the same as the site's own page");

  console.log(`\n${pass} passed, ${fail} failed`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
