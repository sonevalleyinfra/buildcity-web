import { useState } from "react";
import BuyBar, { AddToCartButton, MainButton } from "../product/BuyBar";
import PriceLine from "../product/PriceLine";
import useJustAdded from "../product/useJustAdded";
import Choices from "../ui/Choices";
import QtyStepper from "../ui/QtyStepper";
import ShadePicker from "./ShadePicker";
import { useCart } from "../../context/CartContext";
import { tinLabel } from "../../utils/paintPricing";
import { colourRates, inColour, makePaintCartItem, tinChoices, tinsInCart, tinsLeft } from "../../utils/paintCart";
import { countLabel, discountPercent, realMrp, rupees } from "../../utils/priceDisplay";

const perLitre = (tin) => Math.round((tin.price / tin.ml) * 1000);

/** Colour, tin size, number of tins and the total. Used in the card's sheet (onAdded closes it) and on the product page. */
export default function TinPicker({ product, onAdded, onBuyNow }) {
  const { items, addItem } = useCart();
  const [chosenMl, setChosenMl] = useState(null);
  const [chosenShade, setChosenShade] = useState(null);
  const [wanted, setWanted] = useState(1);
  const [justAdded, flashAdded] = useJustAdded();

  // Only a shop that has said what a colour costs mixes one
  const colours = colourRates(product);
  const shade = colours && chosenShade;
  const tins = tinChoices(product).map((t) => inColour(t, shade, colours));
  const left = (tin) => tinsLeft(product, tin, items);
  const tin = tins.find((t) => t.ml === chosenMl) || tins.find((t) => left(t) > 0) || tins[0];
  if (!tin) return null;
  const max = left(tin);
  const qty = Math.max(1, Math.min(wanted, max));
  const label = (t) => (t.ml ? tinLabel(t.ml) : product.unit);
  const off = discountPercent(tin.price, tin.mrp);
  const inCart = tinsInCart(items, product.id);
  // The size that costs least per litre, when it saves something over the others
  const rates = tins.length > 1 ? tins.map(perLitre) : [];
  const bestRate = rates.length > 0 && Math.min(...rates) < Math.max(...rates) ? Math.min(...rates) : null;

  const line = () => makePaintCartItem(product, tinChoices(product).find((t) => t.ml === tin.ml), shade);
  const add = () => {
    addItem(line(), qty);
    setWanted(1);
    if (onAdded) onAdded();
    else flashAdded();
  };

  return (
    <div className="space-y-6" data-testid="tin-picker">
      {onBuyNow && <PriceLine price={tin.price} mrp={tin.mrp} unit={label(tin)} />}
      {colours && <ShadePicker product={product} rates={colours} value={shade} onChange={setChosenShade} />}
      <Choices
        legend="Tin size" value={tin.ml} onChange={setChosenMl}
        options={tins.map((t) => ({
          value: t.ml,
          label: label(t),
          price: `₹${rupees(t.price)}`,
          note: left(t) < 1 ? "Out of stock" : t.ml ? `₹${rupees(perLitre(t))} a litre` : "",
          good: perLitre(t) === bestRate,
          disabled: left(t) < 1,
        }))}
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

      <BuyBar inline={!onBuyNow} testId="tin-total" total={tin.price * qty} was={realMrp(tin.price, tin.mrp) * qty} note={onBuyNow || off === 0 ? `${countLabel(qty, "tin")} of ${label(tin)}` : `${off}% off on MRP`}>
        <AddToCartButton justAdded={justAdded} main={!onBuyNow} onClick={add} disabled={max < 1} className={onBuyNow ? "" : "px-7"} />
        {onBuyNow && <MainButton onClick={() => onBuyNow({ ...line(), qty })} disabled={max < 1}>Buy Now</MainButton>}
      </BuyBar>
    </div>
  );
}
