import { useState } from "react";
import { Button, Card } from "../../pages/vendor/ui/primitives";
import { readColorantRates } from "../../utils/colorantRates";
import { rupees } from "../../utils/priceDisplay";
import ColorantRatesSheet from "./ColorantRatesSheet";

/** On the shop's Products tab: what it asks for a mixed colour. paints: its paints that can be mixed. */
export default function ColorantRatesCard({ paints, onSave }) {
  const [isOpen, setIsOpen] = useState(false);
  const rates = readColorantRates(paints[0].colorantRates);
  const save = async (typed) => {
    await onSave(typed);
    setIsOpen(false);
  };
  return (
    <Card className="mb-4 flex items-center gap-4 px-4 py-3.5 sm:px-5" data-testid="mixed-colours">
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold text-navy-950">Mixed colours</h2>
        <p className="mt-0.5 text-[13px] leading-snug text-slate-600 tabular-nums">
          {rates ? `Light ₹${rupees(rates.light)}, medium ₹${rupees(rates.medium)} and dark ₹${rupees(rates.dark)} more a litre` : "Customers can't choose a colour yet. Set what one costs at your shop."}
        </p>
      </div>
      <Button variant="secondary" onClick={() => setIsOpen(true)} aria-label={rates ? "Change the rates for mixed colours" : "Set the rates for mixed colours"} className="shrink-0">{rates ? "Change" : "Set rates"}</Button>
      {isOpen && <ColorantRatesSheet paints={paints} rates={rates} onSave={save} onClose={() => setIsOpen(false)} />}
    </Card>
  );
}
