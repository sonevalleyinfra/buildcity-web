import { useState } from "react";
import BuyBar, { AddToCartButton, MainButton } from "../product/BuyBar";
import CostCard from "../product/CostCard";
import PriceLine from "../product/PriceLine";
import useJustAdded from "../product/useJustAdded";
import Choices from "../ui/Choices";
import LoadIcon from "./LoadIcon";
import TmtQtyInput from "./TmtQtyInput";
import { useCart } from "../../context/CartContext";
import { costWithCart } from "../../utils/loadCost";
import { rupees } from "../../utils/priceDisplay";
import { findSize, formatQty, LOOSE_LOADS, MAX_LOOSE_QTY, NO_SIZE, round2, sellableSizes, sizeText } from "../../utils/steelPricing";
import { isTmtItem, makeTmtCartItem } from "../../utils/tmtCart";

const [TROLLEY] = LOOSE_LOADS;
const whole = (n) => `₹${rupees(Math.round(n))}`;

// "About 2½ trolleys": the load people picture when they hear a CFT figure
function loadsText(qty) {
  const halves = Math.round((qty / TROLLEY.qty) * 2) / 2;
  if (halves < 0.5) return "Less than half a trolley";
  const full = Math.floor(halves);
  return `About ${full || ""}${halves % 1 ? "½" : ""} ${halves > 1 ? "trolleys" : "trolley"}`;
}

/** Product page for sand and gitti: size (where the material has sizes), quantity in CFT, and the full cost with delivery */
export default function LooseBuyPanel({ product, onBuyNow }) {
  const { items, addTmt } = useCart();
  const { tmt } = product;
  const sizes = sellableSizes(tmt);
  const sized = !(sizes.length === 1 && sizes[0].mm === NO_SIZE);
  const [chosenMm, setChosenMm] = useState(null);
  const [wantedQty, setWantedQty] = useState(Math.max(tmt.minQty, TROLLEY.qty));
  const [justAdded, flashAdded] = useJustAdded();

  // 20 mm is the usual gitti for slab and column work
  const size = findSize(tmt, chosenMm) || findSize(tmt, 20) || sizes[0];
  const qty = Math.max(1, Math.min(wantedQty, MAX_LOOSE_QTY));
  const inCart = items.filter((i) => isTmtItem(i) && i.productId === product.id).reduce((sum, i) => sum + (Number(i.qty) || 0), 0);

  const line = makeTmtCartItem(product, size.mm, qty);
  const cost = costWithCart(line, items);
  const withCart = cost.cartKg > 0;
  const { delivery } = cost;
  // The shop's minimum is for this product, all its sizes together. Buy Now orders this line alone.
  const short = Math.max(0, tmt.minQty - qty - inCart);
  const shortAlone = Math.max(0, tmt.minQty - qty);

  const nudges = [
    short > 0 && { key: "minimum", add: short, text: "to reach the minimum order" },
    delivery.next && {
      key: "delivery",
      add: Math.ceil(delivery.next.addKg),
      text: delivery.next.charge === 0 ? "for free delivery" : `to bring delivery down to ₹${rupees(delivery.next.charge)}`,
    },
    cost.nextStep && { key: "bulk", add: Math.ceil(cost.nextStep.minKg - cost.listingKg), text: `for ${cost.nextStep.pct}% off` },
  ]
    .filter((n) => n && qty + n.add <= MAX_LOOSE_QTY)
    .map((n) => ({ ...n, amount: formatQty("CFT", n.add) }));

  const add = () => {
    addTmt(product, size.mm, qty);
    flashAdded();
  };

  return (
    <div className="space-y-6" data-testid="loose-buy-panel">
      <PriceLine price={size.rate} unit={`CFT${sized ? ` for ${sizeText("CFT", size.mm)}` : ""}`}>
        <p className="mt-1.5 text-sm text-slate-600 tabular-nums">
          {whole(size.rate * TROLLEY.qty)} for a tractor trolley of about {TROLLEY.qty} CFT
        </p>
      </PriceLine>

      {sized && (
        <Choices
          layout="row" legend="Size" value={size.mm} onChange={setChosenMm}
          options={sizes.map((s) => ({ value: s.mm, label: `${s.mm} mm`, note: `₹${rupees(s.rate)} / CFT` }))}
        />
      )}

      <div>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <span className="text-[15px] font-semibold text-navy-950">Quantity</span>
          <span className="text-[13px] text-slate-600 tabular-nums">Minimum {formatQty("CFT", tmt.minQty)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <TmtQtyInput value={qty} max={MAX_LOOSE_QTY} perKg unit="CFT" label="quantity in CFT" onChange={setWantedQty} />
          <p className="text-sm text-slate-600 tabular-nums">{loadsText(qty)}</p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {LOOSE_LOADS.filter((load) => load.qty >= tmt.minQty).map((load) => {
            const on = qty === load.qty;
            return (
              <button
                key={load.name} type="button" onClick={() => setWantedQty(load.qty)} aria-pressed={on}
                className={`flex h-14 cursor-pointer select-none items-center gap-3 rounded-xl px-3 text-left transition-colors active:scale-[0.98] ${on ? "bg-navy-950 text-white" : "bg-cement-100 text-navy-950 hover:bg-cement-200"}`}
              >
                <LoadIcon name={load.name} className={`h-7 w-12 shrink-0 ${on ? "[&_.text-brand-600]:text-brand-400" : ""}`} />
                <span className="min-w-0 leading-tight tabular-nums">
                  <span className="block truncate text-sm font-semibold">{load.name}</span>
                  <span className={`block text-xs ${on ? "text-slate-300" : "text-slate-600"}`}>{load.qty} CFT</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <CostCard
        testId="loose-cost"
        rows={[
          { label: `${formatQty("CFT", qty)} x ₹${rupees(cost.rate)}`, value: `₹${rupees(cost.goods)}` },
          ...(cost.pct > 0 ? [{ label: `${cost.pct}% bulk discount included`, value: `You save ₹${rupees(round2((size.rate - cost.rate) * qty))}`, good: true }] : []),
          {
            label: withCart ? `Delivery, together with the ${formatQty("CFT", cost.cartKg)} in your cart` : "Delivery",
            value: delivery.charge === 0 ? "Free" : `₹${rupees(delivery.charge)}`,
            good: delivery.charge === 0,
          },
        ]}
        total={withCart ? { label: "This load, before delivery", value: whole(cost.goods) } : { label: "Total", value: whole(cost.goods + delivery.charge) }}
        nudges={nudges} onNudge={(n) => setWantedQty(qty + n.add)}
      />

      {short > 0 && sized && (
        <p className="text-sm leading-relaxed text-slate-600 tabular-nums">Orders start at {formatQty("CFT", tmt.minQty)}. Add this to your cart and mix sizes to reach it.</p>
      )}
      <p className="text-[13px] leading-relaxed text-slate-600">Measured loose when it is loaded; a little settling on the way is normal.</p>

      <BuyBar
        total={Math.round(withCart ? cost.goods : cost.goods + delivery.charge)}
        note={`${formatQty("CFT", qty)}, ${withCart ? "before delivery" : "delivered"}`}
      >
        <AddToCartButton justAdded={justAdded} main={withCart} onClick={add} />
        {!withCart && <MainButton onClick={() => onBuyNow(line)} disabled={shortAlone > 0}>Buy Now</MainButton>}
      </BuyBar>
    </div>
  );
}
