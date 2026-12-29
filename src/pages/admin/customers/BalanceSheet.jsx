import Choices from "../../../components/ui/Choices";
import FormSheet from "../../../components/ui/FormSheet";
import useCheckedForm from "../../../components/ui/useCheckedForm";
import { saveToServer } from "../../../config/saveToServer";
import { rupees } from "../../../utils/priceDisplay";
import { Field } from "../../vendor/ui/primitives";

const WAYS = [
  { value: "CREDIT", label: "Add money" },
  { value: "DEBIT", label: "Take out" },
];
const amountOf = (typed) => Math.round(Number(typed) * 100) / 100;

function Form({ id, send, balance }) {
  const form = useCheckedForm({ action: "CREDIT", amount: "", reason: "" }, ({ action, amount, reason }) => ({
    amount: !(amountOf(amount) > 0) ? "Enter an amount of more than ₹0." : action === "DEBIT" && amountOf(amount) > balance ? `There is only ₹${rupees(balance)} in this wallet.` : "",
    reason: reason.trim() ? "" : "Write what it is for. The customer reads it in their passbook.",
  }));
  const { action, amount } = form.values;
  const after = balance + (action === "DEBIT" ? -1 : 1) * (amountOf(amount) || 0);
  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (good) send({ action: good.action, amount: amountOf(good.amount), reason: good.reason.trim() });
  };
  return (
    <form id={id} ref={form.formRef} onSubmit={submit} noValidate className="space-y-5">
      <Choices legend="What to do" options={WAYS} value={action} onChange={(next) => form.set("action", next)} compact />
      <Field
        label="Amount" prefix="₹" {...form.field("amount")} type="text" inputMode="decimal" autoComplete="off" placeholder="100"
        onChange={(e) => form.set("amount", e.target.value.replace(/[^\d.]/g, "").slice(0, 9))}
        hint={amountOf(amount) > 0 && after >= 0 ? `The wallet has ₹${rupees(after)} after this.` : `The wallet has ₹${rupees(balance)} now.`}
      />
      <Field label="What it is for" {...form.field("reason")} autoComplete="off" maxLength={120} placeholder="e.g. Sorry for the late delivery" hint="The customer reads this in their passbook." />
    </form>
  );
}

/** Add money to a customer's wallet or take some out. onSaved(newBalance, text): the text says what happened. */
export default function BalanceSheet({ customer, name, balance, onSaved, onClose }) {
  const save = async ({ action, amount, reason }) => {
    const { newBalance, repeated } = await saveToServer("POST", "/api/v1/admin/wallet-adjust", { userId: customer.id, amount, action, reason });
    onSaved(newBalance, repeated
      ? `Already done the first time: it was counted once, not twice. The wallet has ₹${rupees(newBalance)}.`
      : `Saved. ${name} has ₹${rupees(newBalance)} in the wallet now.`);
  };
  return (
    <FormSheet title="Change the wallet balance" subtitle={`${name}, ${customer.phone}`} action="Save" fullHeightMobile={false} onSend={save} onClose={onClose}>
      {(wired) => <Form {...wired} balance={balance} />}
    </FormSheet>
  );
}
