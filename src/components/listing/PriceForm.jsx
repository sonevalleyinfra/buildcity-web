import { useState } from "react";
import { Button, Field, Switch } from "../../pages/vendor/ui/primitives";
import { cardFacts, priceUnit } from "../../utils/cardFacts";
import { discountPercent, rupees } from "../../utils/priceDisplay";
import { isCement, unitCount } from "../../utils/productPacks";
import Choices from "../ui/Choices";
import { MAX_PACK, PACK_SIZES, cleanCount, cleanMoney, packPrice, previewOf, withPacks } from "./priceDraft";

const plural = (unit) => unitCount(2, unit).replace(/^2 /, "");

function PackRate({ qty, form, product, listing, money }) {
  const { values, problems } = form;
  const rate = Number(values[`rate${qty}`]);
  const off = discountPercent(rate, Number(values.mrp));
  const one = Number(values.price);
  const note = !(rate > 0) ? "" : `₹${rupees(packPrice(values, qty, listing))} for ${unitCount(qty, product.unit)}${off > 0 ? `, ${off}% off the MRP` : ""}`;
  // Nothing wrong with it, but a pack should be worth buying
  const dear = !isCement(product) && one > 0 && rate >= one && !problems[`rate${qty}`];
  return (
    <Field
      label={unitCount(qty, product.unit)} {...money(`rate${qty}`)} suffix={`/ ${priceUnit(product)}`}
      hint={dear ? `${note}. ${rate > one ? "More than" : "The same as"} your price for one.` : note}
    />
  );
}

function OtherSize({ unit, onAdd }) {
  const [text, setText] = useState("");
  const qty = Number(text);
  const isGood = qty >= 2 && qty <= MAX_PACK;
  const add = () => {
    if (!isGood) return;
    onAdd(qty);
    setText("");
  };
  return (
    <Field
      label="Another pack size" optional type="text" inputMode="numeric" autoComplete="off" suffix={plural(unit)} placeholder="25" value={text}
      onChange={(e) => setText(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 5))}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        add();
      }}
      action={<Button variant="secondary" disabled={!isGood} onClick={add} className="min-h-12 shrink-0">Add pack</Button>}
    />
  );
}

function CustomersSee({ values, product }) {
  if (!(Number(values.price) > 0)) return null;
  const { price, mrp, off, from, unit, min } = cardFacts(previewOf(values, product));
  return (
    <section aria-label="Customers see" className="rounded-2xl bg-cement-50 px-4 py-3.5">
      <p className="text-[13px] text-slate-600">Customers see</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
        <span className="whitespace-nowrap text-slate-600">
          {from && <span className="text-sm">From </span>}
          <span className="rate text-[26px] text-navy-950">₹{rupees(price)}</span>
          <span className="text-sm"> / {unit}</span>
        </span>
        {off > 0 && <span className="whitespace-nowrap text-sm"><s className="text-slate-500">₹{rupees(mrp)}</s> <span className="font-semibold text-emerald-700">{off}% off</span></span>}
      </p>
      {min && <p className="mt-0.5 text-[13px] text-slate-600">{min}</p>}
      {Number(values.stockQty) === 0 && String(values.stockQty) !== "" && <p className="mt-0.5 text-[13px] font-medium text-amber-700">Sold out</p>}
    </section>
  );
}

/**
 * What a shop sets for a product with one price. form: useCheckedForm(…, priceProblems); product: from the catalogue or
 * a saved listing; listing: only when it is already on sale; suggested: BuildCity's price for one, 0 for none.
 */
export default function PriceForm({ form, product, listing, suggested }) {
  const { values, set, field } = form;
  const money = (name) => ({ ...field(name), type: "text", inputMode: "decimal", autoComplete: "off", prefix: "₹", onChange: (e) => set(name, cleanMoney(e.target.value)) });
  const off = discountPercent(Number(values.price), Number(values.mrp));
  const setPacks = (packs) => {
    const next = withPacks(values, packs);
    for (const qty of next.packs) if (values[`rate${qty}`] === undefined) set(`rate${qty}`, next[`rate${qty}`]);
    set("packs", next.packs);
  };
  const sizes = [...new Set([...PACK_SIZES, ...values.packs])].sort((a, b) => a - b);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 items-start gap-3">
        <Field label="MRP" optional {...money("mrp")} hint="As printed on the pack" />
        <Field
          label="Selling price" {...money("price")}
          hint={
            suggested > 0 && !values.price ? (
              <button type="button" onClick={() => set("price", String(suggested))} className="min-h-9 cursor-pointer text-left font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-600">
                Use ₹{rupees(suggested)}, suggested
              </button>
            ) : off > 0 ? `${off}% off the MRP` : `For one ${priceUnit(product)}`
          }
        />
      </div>
      <Field
        label="Stock" {...field("stockQty")} type="text" inputMode="numeric" autoComplete="off" suffix={plural(product.unit)} onChange={(e) => set("stockQty", cleanCount(e.target.value))}
        hint="Goes down by itself when customers order. 0 shows it as sold out."
      />

      <section className="space-y-4 border-t border-cement-200 pt-5">
        <Switch
          label="Lower price for bigger packs" checked={values.packsOn} onChange={(on) => set("packsOn", on)}
          hint={isCement(product) ? "Customers can then buy only these packs, not a single bag." : "Customers choose between one and the packs you add."}
        />
        {values.packsOn && (
          <>
            <Choices
              legend="Packs you sell" name="packs" error={form.problems.packs} multiple compact layout="wrap" value={values.packs} onChange={setPacks}
              options={sizes.map((qty) => ({ value: qty, label: unitCount(qty, product.unit) }))}
            />
            <OtherSize unit={product.unit} onAdd={(qty) => setPacks([...values.packs, qty])} />
            {values.packs.length > 0 && (
              <div>
                <p className="text-[15px] font-semibold text-navy-950">Your rate in each pack</p>
                <div className="mt-3 grid grid-cols-2 items-start gap-x-3 gap-y-4">
                  {values.packs.map((qty) => <PackRate key={qty} qty={qty} form={form} product={product} listing={listing} money={money} />)}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <CustomersSee values={values} product={product} />
    </div>
  );
}
