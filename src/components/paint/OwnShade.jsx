import { AuthField } from "../ui/AuthForm";
import Choices from "../ui/Choices";
import useCheckedForm from "../ui/useCheckedForm";
import { findShade, suitsPaint } from "../../data/paintShades";
import { cleanShadeCode, SHADE_TIERS } from "../../utils/colorantRates";
import { extraText, tierName } from "./shadeText";
import TierSamples from "./TierSamples";

/** A colour that isn't in our list, by its code from a shade card. start: what the code field begins with. */
export default function OwnShade({ product, rates, start = "", onPick }) {
  const listed = (code) => findShade(cleanShadeCode(code));
  const { formRef, values, problems, field, set, check } = useCheckedForm({ code: start, tier: "" }, ({ code, tier }) => {
    const known = listed(code);
    return {
      code: !code.trim() ? "Enter the code from the shade card."
        : !cleanShadeCode(code) ? "Use English letters and numbers, up to 20."
        : known && !suitsPaint(known, product) ? `${known.name} is for inside walls only. Choose another colour for this paint.`
        : "",
      tier: known || tier ? "" : "Say how dark the colour is.",
    };
  });
  const known = listed(values.code);

  const submit = (e) => {
    e.preventDefault();
    if (check()) onPick(known || { code: cleanShadeCode(values.code), name: "", tier: values.tier, hex: "" });
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-4" data-testid="own-shade">
      <AuthField
        label="Code of the colour" {...field("code")} type="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} placeholder="Like 8765 or YR 2052"
        hint={known ? `${known.name}, a ${known.tier} colour of our list` : "The shop mixes what you write here."}
      />
      {!known && (
        <Choices
          legend="How dark is it?" layout="wrap" name="tier" value={values.tier} onChange={(tier) => set("tier", tier)} error={problems.tier}
          options={SHADE_TIERS.map((tier) => ({ value: tier, label: tierName(tier), note: extraText(rates, tier, true), art: () => <TierSamples tier={tier} /> }))}
        />
      )}
      <button type="submit" className="h-12 w-full cursor-pointer rounded-xl border border-brand-600 bg-white text-[15px] font-semibold text-brand-700 transition-colors hover:bg-brand-50 active:scale-[0.99]">Use this colour</button>
    </form>
  );
}
