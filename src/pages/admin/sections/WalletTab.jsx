import { useCallback, useEffect, useState } from "react";
import { WalletIcon } from "../../../components/ui/Icons";
import useCheckedForm from "../../../components/ui/useCheckedForm";
import { useAdmin } from "../../../context/AdminContext";
import useSaveAction from "../../../utils/useSaveAction";
import { Button, Card, EmptyState, Field, PageHeader, Spinner, Switch } from "../../vendor/ui/primitives";
import { rulesDraft, rulesInWords, rulesProblems, rulesToSave } from "../walletRules";

const digits = (typed) => typed.replace(/[^\d.]/g, "").slice(0, 8);

/** A rule that can be switched on and off, with its numbers while it is on */
function Rule({ label, hint, checked, onChange, children }) {
  return (
    <section className="border-t border-cement-200 py-5 first:border-t-0 first:pt-0 last:pb-0">
      <Switch label={label} hint={hint} checked={checked} onChange={onChange} />
      {checked && <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>}
    </section>
  );
}

function Rules({ settings, say }) {
  const { updateWalletSettings } = useAdmin();
  const { busy, run } = useSaveAction();
  const form = useCheckedForm(rulesDraft(settings), rulesProblems);
  const { values, set } = form;
  const number = (name) => ({ ...form.field(name), type: "text", inputMode: "decimal", autoComplete: "off", onChange: (e) => set(name, digits(e.target.value)) });
  const words = rulesInWords(values);
  const earns = values.cashbackEnabled || values.referralEnabled;
  const isChanged = JSON.stringify(rulesToSave(values)) !== JSON.stringify(rulesToSave(rulesDraft(settings)));

  const submit = async (e) => {
    e.preventDefault();
    const good = form.check();
    if (good && (await run("save", () => updateWalletSettings(rulesToSave(good))))) say("Saved. The new rules count from the next order.");
  };
  return (
    <form ref={form.formRef} onSubmit={submit} noValidate className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-4">
        <Card className="p-4 sm:p-5">
          <h2 className="mb-4 text-base font-semibold text-navy-950">What customers earn</h2>
          <Rule label="Cashback" hint="Part of the material cost comes back into the wallet after delivery." checked={values.cashbackEnabled} onChange={(on) => set("cashbackEnabled", on)}>
            <Field label="Cashback" suffix="% of the material cost" {...number("cashbackValue")} />
            <Field label="At most per order" prefix="₹" hint="0 for no limit" {...number("maxCashbackCap")} />
          </Rule>
          <Rule label="Referral reward" hint="Whoever brought a customer in is paid each time an order of theirs is delivered." checked={values.referralEnabled} onChange={(on) => set("referralEnabled", on)}>
            <Field label="Reward" suffix="% of the material cost" {...number("referrerReward")} />
            <Field label="Most reward per order" prefix="₹" hint="0 for no limit" {...number("maxReferralRewardCap")} />
          </Rule>
          {earns && (
            <div className="border-t border-cement-200 pt-5">
              <div className="sm:w-1/2 sm:pr-2">
                <Field label="Orders count from" prefix="₹" hint="Material only, without delivery. 0 for every order." {...number("minOrderForCashback")} />
              </div>
            </div>
          )}
        </Card>
        <Card className="p-4 sm:p-5">
          <Rule label="Paying with wallet money" hint="Customers can use what is in their wallet at checkout." checked={values.walletRedeemEnabled} onChange={(on) => set("walletRedeemEnabled", on)}>
            <Field label="Up to" suffix="% of an order" {...number("maxWalletUsagePercent")} />
            <Field label="Most wallet money per order" prefix="₹" {...number("maxWalletUsageFlat")} />
          </Rule>
        </Card>
      </div>
      <Card className="p-4 sm:p-5 lg:sticky lg:top-6">
        <h2 className="text-base font-semibold text-navy-950">What customers read</h2>
        <dl className="mt-3 space-y-4 text-[15px] leading-snug text-slate-700 tabular-nums">
          {[["Cashback", words.cashback], ["Bringing in a friend", [words.referral, words.referralLimits].filter(Boolean).join(" ")], ["At checkout", words.use]].map(([title, text]) => (
            <div key={title}>
              <dt className="font-semibold text-navy-950">{title}</dt>
              <dd className="mt-0.5">{text || "Nothing. This is switched off or not finished."}</dd>
            </div>
          ))}
        </dl>
        <Button type="submit" disabled={busy !== null || !isChanged} className="mt-5 min-h-12 w-full text-[15px]">{busy ? <><Spinner /> Saving</> : "Save settings"}</Button>
        {!isChanged && <p className="mt-2 text-center text-[13px] text-slate-600">These rules are in use.</p>}
      </Card>
    </form>
  );
}

/** What customers earn and how they may use their wallet. onCustomers() opens the list where one wallet is changed. */
export default function WalletTab({ say, onCustomers }) {
  const { walletSettings, fetchWalletSettings } = useAdmin();
  // The form starts only from what the server has saved, never from the app's own starting values
  const [state, setState] = useState("loading");
  const load = useCallback(async () => {
    setState("loading");
    setState((await fetchWalletSettings()) ? "ready" : "failed");
  }, [fetchWalletSettings]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div>
      <PageHeader title="Wallet and rewards" subtitle="The rules for every customer. One customer's balance is under Customers." actions={<Button variant="secondary" size="sm" onClick={onCustomers}>Customers</Button>} />
      {state === "ready" ? (
        // A new form when the saved rules change
        <Rules key={JSON.stringify(rulesDraft(walletSettings))} settings={walletSettings} say={say} />
      ) : state === "failed" ? (
        <Card><EmptyState icon={WalletIcon} title="The rules couldn't be loaded" description="Check your internet connection, then try again." action={<Button variant="secondary" onClick={load}>Try again</Button>} /></Card>
      ) : (
        <div role="status" aria-label="Loading the rules" className="vd-skeleton h-80 rounded-2xl" />
      )}
    </div>
  );
}
