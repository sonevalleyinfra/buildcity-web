import test from "node:test";
import assert from "node:assert/strict";
import { GRADES, constructionServices, materialsOf } from "../data/servicesData.js";
import { areaFrom, areaProblem, bookingMessage, bookingRows, findService, lakhText, newReference, serviceEstimate, visitDays, visitProblems, wayText } from "./serviceBooking.js";

const house = findService("construction");
const map = findService("architect");
// 28 Dec 2026, 11:45 pm in India
const LATE = Date.parse("2026-12-28T18:15:00Z");

test("the estimate is the rate of the grade times the size", () => {
  assert.deepEqual(serviceEstimate({ service: house, withMaterial: true, grade: "basic", area: 1000 }), { rate: 1550, total: 1550000 });
  assert.deepEqual(serviceEstimate({ service: house, withMaterial: true, grade: "premium", area: 1000 }), { rate: 1782, total: 1782000 });
  assert.deepEqual(serviceEstimate({ service: house, withMaterial: false, grade: "premium", area: 1000 }), { rate: 240, total: 240000 });
  assert.deepEqual(serviceEstimate({ service: map, withMaterial: true, grade: "super_luxury", area: 1200 }), { rate: 45, total: 54000 });
  assert.equal(serviceEstimate({ service: house, withMaterial: true, grade: "basic", area: "" }).total, 0);
  assert.equal(serviceEstimate({ service: house, withMaterial: true, grade: "basic", area: 1000.55 }).total, 1550853); // whole rupees
});

test("any size from the service's smallest one on is fine", () => {
  assert.equal(areaProblem(house, 1025), "");
  assert.equal(areaProblem(house, 500), "");
  assert.match(areaProblem(house, 499), /from 500 sq ft/);
  assert.match(areaProblem(house, ""), /Enter the size/);
  assert.match(areaProblem(house, 100001), /Up to 1,00,000 sq ft/);
});

test("the size in an address is used only when it is one", () => {
  assert.equal(areaFrom("2000"), 2000);
  assert.equal(areaFrom("1200.4"), 1200);
  assert.equal(areaFrom("100000"), 100000);
  for (const text of [null, "", "0", "-5", "100001", "1e99", "abc", "Infinity"]) assert.equal(areaFrom(text), 0, String(text));
});

test("amounts are said the way people say them", () => {
  assert.equal(lakhText(18000), "₹18,000");
  assert.equal(lakhText(99999), "₹99,999");
  assert.equal(lakhText(100000), "₹1 lakh");
  assert.equal(lakhText(1782000), "₹17.8 lakh");
  assert.equal(lakhText(9990000), "₹99.9 lakh");
  assert.equal(lakhText(9996000), "₹1 crore");
  assert.equal(lakhText(12400000), "₹1.24 crore");
});

test("visits start tomorrow by India's calendar", () => {
  const days = visitDays(LATE);
  assert.equal(days.length, 7);
  assert.deepEqual(days[0], { value: "2026-12-29", label: "Tomorrow", note: "29 Dec" });
  assert.deepEqual(days[3], { value: "2027-01-01", label: "Fri", note: "1 Jan" });
});

test("the visit form needs a name, a number, an address and an area", () => {
  const good = { fullName: "Asha", phone: "9876543210", line: "Plot 1, Lane 4", place: "lanka" };
  assert.deepEqual(visitProblems(good), { fullName: "", phone: "", line: "", place: "" });
  const bad = visitProblems({ fullName: "", phone: "98", line: "x", place: "" });
  assert.ok(Object.values(bad).every(Boolean), JSON.stringify(bad));
});

test("every grade says what goes into a house, for every material", () => {
  for (const grade of GRADES) for (const material of materialsOf(house, grade.id)) assert.ok(material.brands, `${grade.id} ${material.id}`);
  for (const service of constructionServices.filter((s) => s.id !== "architect")) assert.ok(materialsOf(service, "basic").length > 0, service.id);
  assert.deepEqual(materialsOf(map, "basic"), []);
  // Other work names the brands to choose from and promises none of them for a grade
  assert.equal(materialsOf(findService("painting"), "basic")[1].brands, materialsOf(findService("painting"), "super_luxury")[1].brands);
});

test("the message holds everything the customer chose and nothing that was left out", () => {
  const booking = {
    reference: "BC-VNS-123456", service: "construction", withMaterial: true, grade: "premium", area: 1000, works: ["Renovation"], brands: { Cement: "UltraTech" },
    visit: { fullName: "Asha", phone: "9876543210", line: "Plot 1, Lane 4", place: "lanka", day: "2026-12-29", time: "10 am to 1 pm", site: { building: "House" }, note: "" },
  };
  assert.equal(
    bookingMessage(booking),
    [
      "*BuildCity service booking BC-VNS-123456*",
      "Service: Construction services",
      "Work: Renovation",
      "Price: With material, Premium, ₹1,782 / sq ft",
      "Brands: Cement: UltraTech",
      "Size: 1,000 sq ft",
      "Estimate: ₹17,82,000",
      "Contact: Asha (+91 9876543210)",
      "Address: Plot 1, Lane 4",
      "Area: Lanka / BHU, Varanasi 221005",
      "Visit: Tue, 29 Dec 2026, 10 am to 1 pm",
      "Building: House",
    ].join("\n")
  );
  const labour = { ...booking, withMaterial: false, works: [], brands: {}, visit: { ...booking.visit, place: "other", site: {} } };
  assert.deepEqual(bookingRows(labour).map(([label]) => label), ["Service", "Price", "Size", "Estimate", "Contact", "Address", "Area", "Visit"]);
  assert.equal(wayText({ service: house, withMaterial: false, grade: "premium" }), "Labour only");
  assert.match(newReference(), /^BC-VNS-\d{6}$/);
});
