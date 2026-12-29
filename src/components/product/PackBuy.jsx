import { useMemo, useRef, useState } from "react";
import BuyBar, { AddToCartButton, MainButton } from "./BuyBar";
import PriceLine from "./PriceLine";
import useJustAdded from "./useJustAdded";
import PackPicker from "../PackPicker";
import QtyStepper from "../ui/QtyStepper";
import { useCart } from "../../context/CartContext";
import { priceUnit, unitHolds } from "../../utils/cardFacts";
import { makePackCartItem } from "../../utils/packCart";
import { generateProductPacks, isPackOnly, lowestPackRate, packRateOf, unitCount, unitWordOf } from "../../utils/productPacks";

/** Buying an ordinary product: one unit at a time, or in the packs its shop sells it in */
export default function PackBuy({ product, onBuyNow }) {
  const { addItem } = useCart();
  const all = useMemo(() => generateProductPacks(product), [product]);
  const packOnly = isPackOnly(product);
  const packs = packOnly ? all.filter((p) => p.isBulk) : all;
  const [chosenQty, setChosenQty] = useState(null); // units in the pack the customer picked
  const [wanted, setWanted] = useState(1);
  const [justAdded, flashAdded] = useJustAdded();
  const list = useRef(null);

  // With several packs the customer picks one. A single pack, or a single unit, needs no choice.
  const pack = packs.find((p) => p.qty === chosenQty) || (packOnly && packs.length > 1 ? null : packs[0]);
  const rate = pack ? packRateOf(pack) : lowestPackRate(product);
  const word = unitWordOf(product.unit);
  const max = pack ? Math.floor(product.stockQty / pack.qty) : 0;
  const qty = Math.max(1, Math.min(wanted, max));
  const units = pack ? qty * pack.qty : 0;

  const showPacks = () => {
    list.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    list.current?.querySelector("button")?.focus({ preventScroll: true });
  };
  const add = () => {
    addItem(makePackCartItem(product, pack), qty);
    flashAdded();
  };

  return (
    <div className="space-y-6">
      <PriceLine price={rate.price} mrp={rate.mrp} unit={packs.length > 1 || packOnly ? word : priceUnit(product)} from={!pack}>
        {unitHolds(product) && <p className="mt-1.5 text-sm text-slate-600">{unitHolds(product)} in a {word}</p>}
      </PriceLine>

      {packs.length > 1 && (
        <div ref={list} data-testid="pack-list">
          <PackPicker packs={packs} selected={pack} onSelect={(p) => setChosenQty(p.qty)} unitWord={word} />
        </div>
      )}

      {pack && max >= 1 && (
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[15px] font-semibold text-navy-950">{pack.isBulk ? `Sets of ${pack.label}` : "Quantity"}</p>
            {packOnly && packs.length === 1 && <p className="mt-0.5 text-[13px] text-slate-600">This shop sells it {pack.label} at a time.</p>}
          </div>
          <QtyStepper value={qty} max={max} label={packOnly ? "Number of packs" : "Quantity"} onChange={setWanted} />
        </div>
      )}

      {!pack ? (
        <BuyBar total={rate.price} note={`per ${word}, lowest rate`}>
          <MainButton onClick={showPacks} className="flex-1 lg:flex-none lg:px-10">Select quantity</MainButton>
        </BuyBar>
      ) : max < 1 ? (
        <BuyBar total={pack.price} note={pack.label}>
          <MainButton disabled className="min-w-0 whitespace-normal text-sm">Not enough stock for this pack</MainButton>
        </BuyBar>
      ) : (
        <BuyBar total={qty * pack.price} was={qty * pack.mrp} note={`Total for ${unitCount(units, product.unit)}`}>
          <AddToCartButton justAdded={justAdded} onClick={add} />
          <MainButton onClick={() => onBuyNow({ ...makePackCartItem(product, pack), qty })}>Buy Now</MainButton>
        </BuyBar>
      )}
    </div>
  );
}
