// Order totals for the web app. The server copy decides what is charged; this one shows the same numbers on screen.
// ==== shared body start (src/utils/orderTotals.js and server/src/orderTotals.js must match; see orderTotals.test.js) ====
// One cart becomes one order per shop. These totals are what the customer sees and what each order charges.

const DEFAULT_DELIVERY_FEE = 49;

// The district's delivery charge. 0 is a real setting (free delivery); the default is only for a missing or invalid one.
function districtFee(region) {
  const raw = region?.baseDeliveryCharge;
  const fee = Number(raw);
  return raw === null || raw === undefined || raw === "" || !Number.isFinite(fee) || fee < 0 ? DEFAULT_DELIVERY_FEE : fee;
}

// shops: [{ goods, delivery }] in rupees. The coupon and the wallet money come off the goods, first shop first; whatever
// one shop's goods can't take moves on to the next shop. Neither ever pays for delivery.
// Each shop collects its own cash, so each order is rounded to whole rupees and the total is their sum.
function orderTotals(shops, { coupon = 0, wallet = 0 } = {}) {
  let couponLeft = Math.max(0, Number(coupon) || 0);
  let walletLeft = Math.max(0, Number(wallet) || 0);
  const orders = shops.map(({ goods, delivery }) => {
    const discount = Math.min(goods, couponLeft);
    couponLeft -= discount;
    // Whole rupees only: wallet money is never split into paise
    const walletPart = Math.min(Math.floor(goods - discount), walletLeft);
    walletLeft -= walletPart;
    return { goods, delivery, discount, wallet: walletPart, total: Math.round(goods + delivery - discount - walletPart) };
  });
  const sum = (key) => Math.round(orders.reduce((all, order) => all + order[key], 0) * 100) / 100;
  return { orders, goods: sum("goods"), delivery: sum("delivery"), discount: sum("discount"), wallet: sum("wallet"), total: sum("total") };
}
// ==== shared body end ====

export { DEFAULT_DELIVERY_FEE, districtFee, orderTotals };
