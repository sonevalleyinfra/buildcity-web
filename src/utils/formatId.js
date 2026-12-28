/**
 * Utility helper to format raw UUIDs / CUIDs into clean, short, masked human-readable IDs
 */
export const formatShortId = (rawId, prefix = "ORD") => {
  if (!rawId) return `#${prefix.toUpperCase()}-*0000`;

  // Remove existing prefix or hashes
  const clean = String(rawId)
    .replace(/^#/g, "")
    .replace(/^(ord|usr|v|p|c|dr|r|vnd|prd|order|user|vendor)[-_]/i, "")
    .replace(/-/g, "")
    .toUpperCase();

  // Always take the last 4 characters for compact masked ID (e.g. #ORD-*ZXFK)
  const lastFour = clean.length > 4 ? clean.slice(-4) : clean;
  return `#${prefix.toUpperCase()}-*${lastFour}`;
};

/**
 * The order number people see, like #261228-4827 (made by server/src/orderNumber.js).
 * An order without one yet, for example from an older cache, shows its older short code.
 */
export const formatOrderNumber = (order) =>
  /^\d{6}-\d{4}$/.test(order?.orderNumber || "") ? `#${order.orderNumber}` : formatShortId(order?.id || order?.orderNumber, "ORD");

/** Whether a search text is part of the order number, or of the short code (#ORD-*83F2) older messages show. */
export const matchesOrderNumber = (order, query) => {
  const plain = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const typed = plain(query);
  return typed !== "" && /^[#\sa-z0-9*-]+$/i.test(query) && [formatOrderNumber(order), formatShortId(order?.id, "ORD")].some((n) => plain(n).includes(typed));
};

/**
 * Utility helper to format any ISO or DB timestamp strictly into Indian Standard Time (IST / Asia/Kolkata)
 */
export const formatDateTimeIST = (dateValue) => {
  if (!dateValue) return "Today";
  try {
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return "Today";
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "Today";
  }
};

