import { useId, useState } from "react";
import { Link } from "react-router-dom";
import BarEnd from "../mart/BarEnd";
import useTmtMart from "../mart/useTmtMart";
import BuyBar, { AddToCartButton, MainButton } from "../product/BuyBar";
import CostCard from "../product/CostCard";
import PriceLine from "../product/PriceLine";
import useJustAdded from "../product/useJustAdded";
import Choices from "../ui/Choices";
import TmtQtyInput from "./TmtQtyInput";
import { TMT_SHOP_PATH } from "../../config/marts";
import { useCart } from "../../context/CartContext";
import { costWithCart } from "../../utils/loadCost";
import { missingKg } from "../../utils/martMinimum";
import { rupees } from "../../utils/priceDisplay";
import { findSize, formatQty, lineKg, round2, sellableSizes, unitWord } from "../../utils/steelPricing";
import { barsFor, isTmtItem, makeTmtCartItem, maxTmtQty } from "../../utils/tmtCart";

const whole = (n) => `₹${rupees(Math.round(n))}`;

/** Product page for TMT: thickness, kg or bars, and the full cost including bulk discount and delivery */
export default function TmtBuyPanel({ product, onBuyNow }) {
  const { items, addTmt } = useCart();
  const { mart, isOpen: isMartOpen } = useTmtMart();
  const { tmt } = product;
  const minimumId = useId();
  const perKg = tmt.sellBy !== "PIECE";
  const unit = unitWord(tmt.sellBy);
  const sizes = sellableSizes(tmt);
  const [chosenMm, setChosenMm] = useState(null);
  const [wantedQty, setWantedQty] = useState(null); // null until the customer has said how much
  const [justAdded, flashAdded] = useJustAdded();

  // 12 mm is the usual size; a size that goes off sale falls back to one that is on sale
  const size = findSize(tmt, chosenMm) || findSize(tmt, 12) || sizes[0];
  const inKg = (kg) => (perKg ? Math.ceil(kg) : barsFor(kg, size.kgPerBar));

  // It starts at what an order still needs: the minimum, less what the cart already holds from this shop
  const shopKg = costWithCart(makeTmtCartItem(product, size.mm, 1), items).cartKg;
  const startQty = missingKg(shopKg, mart) > 0 ? inKg(missingKg(shopKg, mart)) : perKg ? 100 : 10;
  const max = maxTmtQty(tmt, product.stockQty);
  const outOfStock = max < 1;
  const qty = Math.max(1, Math.min(wantedQty ?? startQty, max));
  const left = max - items.filter((i) => isTmtItem(i) && i.productId === product.id).reduce((sum, i) => sum + (Number(i.qty) || 0), 0);

  const line = makeTmtCartItem(product, size.mm, qty);
  const cost = costWithCart(line, items);
  const withCart = cost.cartKg > 0;
  const { delivery } = cost;
  const kg = lineKg(tmt.sellBy, size.kgPerBar, qty);
  const deliveryText = delivery.charge === 0 ? "Free" : `₹${rupees(delivery.charge)}`;
  // Buy Now orders this line alone, so it needs the minimum by itself; the cart can reach it with other brands and sizes
  const shortKg = missingKg(delivery.kg, mart);

  // "Add 300 kg more", in bars for brands sold by the bar. Hidden when there isn't enough stock to do it.
  const nudges = [
    shortKg > 0 && { key: "minimum", add: inKg(shortKg), text: withCart ? "to reach the minimum order" : "to buy this alone" },
    delivery.next && {
      key: "delivery",
      add: inKg(delivery.next.addKg),
      text: delivery.next.charge === 0 ? "for free delivery" : `to bring delivery down to ₹${rupees(delivery.next.charge)}`,
    },
    cost.nextStep && { key: "bulk", add: inKg(cost.nextStep.minKg - cost.listingKg), text: `for ${cost.nextStep.pct}% off` },
  ]
    .filter((n) => n && qty + n.add <= max)
    .map((n) => ({ ...n, amount: formatQty(tmt.sellBy, n.add) }));

  const add = () => {
    addTmt(product, size.mm, qty);
    setWantedQty(qty); // what was added stays on screen
    flashAdded();
  };

  return (
    <div className="space-y-6" data-testid="tmt-buy-panel">
      <div className="lg:flex lg:items-end lg:justify-between lg:gap-4">
        <PriceLine price={size.rate} mrp={size.mrp} unit={`${unit} for ${size.mm} mm`} />
        {isMartOpen && (
          <Link to={TMT_SHOP_PATH} className="mt-1 inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-600 lg:-mb-3">
            Compare all TMT brands
          </Link>
        )}
      </div>

      <Choices
        layout="row" legend="Thickness" hint={`A ${tmt.barLengthM} m bar weighs ${size.kgPerBar} kg`} value={size.mm} onChange={setChosenMm}
        options={sizes.map((s) => ({ value: s.mm, label: `${s.mm} mm`, note: `₹${rupees(s.rate)}`, art: (on) => <BarEnd mm={s.mm} active={on} /> }))}
      />

      <div>
        <p className="mb-2 text-[15px] font-semibold text-navy-950">Quantity</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <TmtQtyInput value={qty} max={max} perKg={perKg} label={perKg ? "quantity in kg" : "quantity in bars"} onChange={setWantedQty} disabled={outOfStock} />
          <p className="text-sm text-slate-600 tabular-nums">
            {perKg ? `About ${formatQty("PIECE", Math.max(1, Math.round(kg / size.kgPerBar)))}` : `${rupees(kg)} kg`}
          </p>
        </div>
      </div>

      {!outOfStock && (
        <CostCard
          testId="tmt-cost"
          rows={[
            { label: `${formatQty(tmt.sellBy, qty)} x ₹${rupees(cost.rate)}`, value: `₹${rupees(cost.goods)}` },
            ...(cost.pct > 0 ? [{ label: `${cost.pct}% bulk discount included`, value: `You save ₹${rupees(round2((size.rate - cost.rate) * qty))}`, good: true }] : []),
            { label: withCart ? `Delivery, together with the ${rupees(cost.cartKg)} kg in your cart` : "Delivery", value: deliveryText, good: delivery.charge === 0 },
          ]}
          total={withCart ? { label: "This TMT, before delivery", value: whole(cost.goods) } : { label: "Total", value: whole(cost.goods + delivery.charge) }}
          nudges={nudges} onNudge={(n) => setWantedQty(qty + n.add)}
        />
      )}

      {left < qty && !outOfStock && (
        <p className="text-sm font-medium text-amber-800 tabular-nums">
          {left < 1 ? "All the available stock is already in your cart." : `Only ${formatQty(tmt.sellBy, left)} more available.`}
        </p>
      )}
      {shortKg > 0 && !outOfStock && (
        <p id={minimumId} className="text-sm leading-relaxed text-slate-600 tabular-nums">
          TMT orders start at {rupees(mart.minQty)} kg. Add this to your cart and mix any brands and thicknesses to reach it.
        </p>
      )}

      {outOfStock ? (
        <BuyBar><MainButton disabled className="flex-1">Out of stock</MainButton></BuyBar>
      ) : (
        <BuyBar
          total={Math.round(withCart ? cost.goods : cost.goods + delivery.charge)}
          note={`${formatQty(tmt.sellBy, qty)}, ${withCart ? "before delivery" : "delivered"}`}
        >
          <AddToCartButton justAdded={justAdded} main={withCart} onClick={add} disabled={left < qty && !justAdded} />
          {/* With more of the shop's TMT in the cart, ordering this alone would cost a second delivery */}
          {!withCart && <MainButton onClick={() => onBuyNow(line)} disabled={shortKg > 0} aria-describedby={shortKg > 0 ? minimumId : undefined}>Buy Now</MainButton>}
        </BuyBar>
      )}
    </div>
  );
}
