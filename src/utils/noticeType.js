// The server stores only a title and a message, so an admin's category travels as the first emoji of the title.
const MARKS = { offer: "🎁", price: "🏷️", info: "📢" };

// The emoji of an order's notice are for the phone's notification bar; on screen it has an icon
const withoutEmoji = (text) => text.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "").replace(/\s+/g, " ").trim();

/** The title to store for a message to every customer. */
export const broadcastTitle = (title, type) => `${MARKS[type] || MARKS.info} ${title.trim()}`;

/** What a stored notice is, and the title to show: { type, title }. */
export function readNotice({ title = "", isBroadcast = false }) {
  const text = title || "";
  for (const [type, mark] of Object.entries(MARKS)) {
    if (text.startsWith(mark)) return { type, title: text.slice(mark.length).trim() };
  }
  // Broadcasts from before the category was kept
  if (isBroadcast) return { type: "info", title: text };
  const lower = text.toLowerCase();
  if (lower.includes("order") || text.includes("📦")) return { type: "order", title: withoutEmoji(text) };
  return { type: /price|rate/.test(lower) ? "price" : "offer", title: text };
}
