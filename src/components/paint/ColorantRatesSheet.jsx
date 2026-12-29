import { Field } from "../../pages/vendor/ui/primitives";
import { checkColorantRates, colorantProblem, SHADE_TIERS } from "../../utils/colorantRates";
import { inColour, tinChoices } from "../../utils/paintCart";
import { tinLabel } from "../../utils/paintPricing";
import { rupees } from "../../utils/priceDisplay";
import FormSheet from "../ui/FormSheet";
import useCheckedForm from "../ui/useCheckedForm";
import { tierName } from "./shadeText";
import TierSamples from "./TierSamples";

const forEachTier = (what) => Object.fromEntries(SHADE_TIERS.map((tier) => [tier, what(tier)]));

// The biggest tin of the shop: there the extra weighs most
const biggestTin = (paints) => paints.flatMap((paint) => tinChoices(paint).filter((tin) => tin.ml).map((tin) => ({ paint, tin }))).reduce((big, one) => (!big || one.tin.ml > big.tin.ml ? one : big), null);

function RatesForm({ id, send, paints, rates }) {
  const { formRef, values, field, check } = useCheckedForm(forEachTier((tier) => (rates ? String(rates[tier]) : "")), (typed) => forEachTier((tier) => colorantProblem(typed, tier)));
  const typed = checkColorantRates(values).value;
  const example = biggestTin(paints);

  const submit = (e) => {
    e.preventDefault();
    const good = check();
    if (good) send(good);
  };
  return (
    <form id={id} ref={formRef} onSubmit={submit} noValidate className="space-y-5">
      <p className="text-sm leading-snug text-slate-700">How much more does a litre cost in a mixed colour? The same for all paints of the shop.</p>
      {SHADE_TIERS.map((tier) => <Field key={tier} label={<span className="flex items-center justify-between gap-3">{tierName(tier)} colour <TierSamples tier={tier} /></span>} {...field(tier)} type="text" inputMode="decimal" autoComplete="off" maxLength={7} prefix="₹" suffix="more a litre" />)}
      {typed && example && (
        <div className="rounded-xl bg-cement-50 px-4 py-3 text-sm leading-snug text-slate-700" data-testid="colour-example">
          <p>{example.paint.name}, {tinLabel(example.tin.ml)} for ₹{rupees(example.tin.price)}, then costs</p>
          <dl className="mt-2 grid grid-cols-3 gap-x-3 tabular-nums">
            {SHADE_TIERS.map((tier) => (
              <div key={tier}><dt className="text-[13px] text-slate-600">{tierName(tier)}</dt><dd className="font-semibold text-navy-950">₹{rupees(inColour(example.tin, { tier }, typed).price)}</dd></div>
            ))}
          </dl>
        </div>
      )}
      <p className="text-[13px] leading-snug text-slate-600">Leave all three empty if the shop mixes no colours. Customers then get the paints in white.</p>
    </form>
  );
}

/** What a shop asks for a mixed colour. paints: its paints that can be mixed; rates: as saved, null for none; onSave(typed) saves and closes. */
export default function ColorantRatesSheet({ paints, rates, subtitle, onSave, onClose }) {
  return (
    <FormSheet title="Mixed colours" subtitle={subtitle} action="Save" note="Customers see the new prices at once." onSend={onSave} onClose={onClose}>
      {(wired) => <RatesForm {...wired} paints={paints} rates={rates} />}
    </FormSheet>
  );
}
