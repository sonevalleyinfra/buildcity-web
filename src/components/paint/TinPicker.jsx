import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import BuyBar, { AddToCartButton, MainButton } from "../product/BuyBar";
import PriceLine from "../product/PriceLine";
import useJustAdded from "../product/useJustAdded";
import Choices from "../ui/Choices";
import QtyStepper from "../ui/QtyStepper";
import ShadePicker from "./ShadePicker";
import { useCart } from "../../context/CartContext";
import { findShadeByParam, formatShadeParam, PURE_WHITE_SHADE } from "../../data/paintShades";
import { COLORANT_EVENT, isTintablePaint, paintScope, resolveColorantRates } from "../../utils/colorantRates";
import { tinLabel, tintedTinPrice } from "../../utils/paintPricing";
import { makePaintCartItem, tinChoices, tinsInCart, tinsLeft } from "../../utils/paintCart";
import { countLabel, discountPercent, realMrp, rupees } from "../../utils/priceDisplay";

const perLitre = (price, ml) => Math.round((price / ml) * 1000);

/** Tin size, colour shade, number of tins and the total. Used in the card's sheet and on the product page. */
export default function TinPicker({ product, onAdded, onBuyNow }) {
  const { items, addItem } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();
  const tins = tinChoices(product);
  const [chosenMl, setChosenMl] = useState(null);
  const [localShade, setLocalShade] = useState(PURE_WHITE_SHADE);
  const [wanted, setWanted] = useState(1);
  const [justAdded, flashAdded] = useJustAdded();
  const [, setRateTick] = useState(0);

  useEffect(() => {
    const bump = () => setRateTick((t) => t + 1);
    window.addEventListener(COLORANT_EVENT, bump);
    return () => window.removeEventListener(COLORANT_EVENT, bump);
  }, []);

  const showShadePicker = isTintablePaint(product);
  const scope = paintScope(product);
  const shadeRates = resolveColorantRates(product);
  const shade = onBuyNow && showShadePicker ? findShadeByParam(searchParams.get("color")) : localShade;

  const setShade = (nextShade) => {
    if (onBuyNow) {
      const next = new URLSearchParams(searchParams);
      const param = formatShadeParam(nextShade);
      if (param) next.set("color", param);
      else next.delete("color");
      setSearchParams(next, { replace: true });
    } else {
      setLocalShade(nextShade);
    }
  };

  const priceOf = (t) => (showShadePicker ? tintedTinPrice(t.price, t.ml, shade.tier, shadeRates) : t.price);
  const mrpOf = (t) => {
    const p = priceOf(t);
    return p > t.mrp ? p : t.mrp;
  };

  const left = (tin) => tinsLeft(product, tin, items);
  const tin = tins.find((t) => t.ml === chosenMl) || tins.find((t) => left(t) > 0) || tins[0];
  if (!tin) return null;
  const activePrice = priceOf(tin);
  const activeMrp = mrpOf(tin);
  const max = left(tin);
  const qty = Math.max(1, Math.min(wanted, max));
  const label = (t) => (t.ml ? tinLabel(t.ml) : product.unit);
  const off = discountPercent(activePrice, activeMrp);
  const inCart = tinsInCart(items, product.id);
  // The size that costs least per litre, when it saves something over the others
  const rates = tins.length > 1 ? tins.map((t) => perLitre(priceOf(t), t.ml)) : [];
  const bestRate = rates.length > 0 && Math.min(...rates) < Math.max(...rates) ? Math.min(...rates) : null;
  const activeShade = showShadePicker ? shade : null;

  const add = () => {
    addItem(makePaintCartItem(product, tin, activeShade), qty);
    setWanted(1);
    if (onAdded) onAdded();
    else flashAdded();
  };

  return (
    <div className="space-y-6" data-testid="tin-picker">
      {onBuyNow && <PriceLine price={activePrice} mrp={activeMrp} unit={label(tin)} />}
      {showShadePicker && <ShadePicker value={shade} onChange={setShade} shadeRates={shadeRates} scope={scope} />}
      <Choices
        legend="Tin size" value={tin.ml} onChange={setChosenMl}
        options={tins.map((t) => {
          const p = priceOf(t);
          const rate = t.ml ? perLitre(p, t.ml) : 0;
          return {
            value: t.ml,
            label: label(t),
            price: `₹${rupees(p)}`,
            note: left(t) < 1 ? "Out of stock" : t.ml ? `₹${rupees(rate)} a litre` : "",
            good: rate > 0 && rate === bestRate,
            disabled: left(t) < 1,
          };
        })}
      />

      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[15px] font-semibold text-navy-950">Number of tins</p>
          {inCart > 0 && (
            <p className="mt-0.5 text-[13px] text-slate-600 tabular-nums">
              {countLabel(inCart, "tin")} already in your cart{max < 1 ? ". That is all the shop has." : ""}
            </p>
          )}
        </div>
        <QtyStepper value={qty} max={max} disabled={max < 1} label="Number of tins" onChange={setWanted} />
      </div>

      <BuyBar inline={!onBuyNow} testId="tin-total" total={activePrice * qty} was={realMrp(activePrice, activeMrp) * qty} note={onBuyNow || off === 0 ? `${countLabel(qty, "tin")} of ${label(tin)}` : `${off}% off on MRP`}>
        <AddToCartButton justAdded={justAdded} main={!onBuyNow} onClick={add} disabled={max < 1} className={onBuyNow ? "" : "px-7"} />
        {onBuyNow && <MainButton onClick={() => onBuyNow({ ...makePaintCartItem(product, tin, activeShade), qty })} disabled={max < 1}>Buy Now</MainButton>}
      </BuyBar>
    </div>
  );
}
