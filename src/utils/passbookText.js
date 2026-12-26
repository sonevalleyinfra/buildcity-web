const TYPES = {
  ORDER_CASHBACK: "Cashback",
  ORDER_REDEMPTION: "Used on an order",
  ORDER_REFUND: "Returned to wallet",
  REFERRAL_BONUS: "Referral reward",
  ADMIN_ADJUST: "BuildCity",
};

/** The two texts of a passbook row. Saved descriptions are also read by the server, so they are reworded only here. */
export function passbookText({ type, description = "" }) {
  const order = description?.match(/#[\w*-]+/)?.[0];
  const label = TYPES[type] || "Wallet";
  if (type === "ORDER_CASHBACK" && order) return { title: `Cashback on order ${order}`, label };
  if (/^Return Wallet Refund/.test(description || "")) return { title: `Returned goods${order ? `, order ${order}` : ""}`, label: TYPES.ORDER_REFUND };
  return { title: description || label, label };
}
