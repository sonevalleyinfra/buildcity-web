const same = (a, b) => (a || "").toString().toLowerCase().trim() === (b || "").toString().toLowerCase().trim();

// The district to switch to when `current` is not one we serve; null when it is fine as it is.
// `current` is what the browser remembered, so its id and name may each hold either one.
export function pickServedRegion(served, current) {
  if (!Array.isArray(served) || served.length === 0) return null;
  const keys = current ? [current.id, current.name].filter(Boolean) : [];
  const stillServed = served.some((r) => keys.some((k) => same(r.id, k) || same(r.name, k)));
  if (stillServed) return null;
  return served.find((r) => same(r.name, "varanasi")) || served[0];
}
