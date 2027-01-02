import { useState } from "react";
import BuyBar, { AddToCartButton, MainButton } from "../product/BuyBar";
import PriceLine from "../product/PriceLine";
import useJustAdded from "../product/useJustAdded";
import Choices from "../ui/Choices";
import QtyStepper from "../ui/QtyStepper";
import { useCart } from "../../context/CartContext";
import { sellableGrades } from "../../utils/gradePricing";
import { gradesInCart, makeGradeCartItem } from "../../utils/gradeCart";
import { countLabel, discountPercent, realMrp, rupees } from "../../utils/priceDisplay";

export default function GradePicker({ product, onAdded, onBuyNow }) {
  const { items, addItem } = useCart();
  const rows = sellableGrades(product.gradeRates);
  const [chosenGrade, setChosenGrade] = useState(null);
  const [wanted, setWanted] = useState(1);
  const [justAdded, flashAdded] = useJustAdded();

  const active = rows.find((g) => g.grade === chosenGrade) || rows[0];
  if (!active) return null;

  const stock = Math.max(0, Number(product.stockQty) || 0);
  const inCart = gradesInCart(items, product.id);
  const max = Math.max(0, stock - inCart);
  const qty = Math.max(1, Math.min(wanted, max));
  const off = discountPercent(active.price, active.mrp);
  const unit = product.unit || "20kg Bag";

  const line = () => makeGradeCartItem(product, active);
  const add = () => {
    addItem(line(), qty);
    setWanted(1);
    if (onAdded) onAdded();
    else flashAdded();
  };

  return (
    <div className="space-y-6" data-testid="grade-picker">
      {onBuyNow && <PriceLine price={active.price} mrp={active.mrp} unit={unit} />}
      <Choices
        legend="Select Option"
        value={active.grade}
        onChange={setChosenGrade}
        options={rows.map((g) => ({
          value: g.grade,
          label: g.grade,
          price: `₹${rupees(g.price)}`,
          note: max < 1 ? "Out of stock" : g.mrp > g.price ? `${discountPercent(g.price, g.mrp)}% off` : "",
          disabled: max < 1,
        }))}
      />

      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[15px] font-semibold text-navy-950">Quantity ({unit})</p>
          {inCart > 0 && (
            <p className="mt-0.5 text-[13px] text-slate-600 tabular-nums">
              {countLabel(inCart, unit)} already in your cart
            </p>
          )}
        </div>
        <QtyStepper value={qty} max={max} disabled={max < 1} label="Quantity" onChange={setWanted} />
      </div>

      <BuyBar
        inline={!onBuyNow}
        testId="grade-total"
        total={active.price * qty}
        was={realMrp(active.price, active.mrp) * qty}
        note={onBuyNow || off === 0 ? `${active.grade} · ${countLabel(qty, unit)}` : `${off}% off on MRP`}
      >
        <AddToCartButton justAdded={justAdded} main={!onBuyNow} onClick={add} disabled={max < 1} className={onBuyNow ? "" : "px-7"} />
        {onBuyNow && <MainButton onClick={() => onBuyNow({ ...line(), qty })} disabled={max < 1}>Buy Now</MainButton>}
      </BuyBar>
    </div>
  );
}
