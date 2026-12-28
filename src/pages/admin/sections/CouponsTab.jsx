import { useState } from "react";
import StaffRow, { RowButton } from "../../../components/staff/StaffRow";
import FormSheet from "../../../components/ui/FormSheet";
import { TagIcon } from "../../../components/ui/Icons";
import useCheckedForm from "../../../components/ui/useCheckedForm";
import { useAdmin } from "../../../context/AdminContext";
import { useAlert } from "../../../context/AlertContext";
import { indiaDay } from "../../../utils/indiaDay";
import useSaveAction from "../../../utils/useSaveAction";
import { PlusIcon } from "../../vendor/ui/icons";
import { Button, Card, EmptyState, Field, PageHeader } from "../../vendor/ui/primitives";
import { couponFacts, couponProblems } from "../couponFacts";

const LOOK = { live: { label: "Live", tone: "good" }, off: { label: "Switched off", tone: "off" }, ended: { label: "Ended", tone: "off" } };
const digits = (typed) => typed.replace(/[^\d.]/g, "").slice(0, 7);

function CouponForm({ id, send, coupon }) {
  const start = coupon
    ? { code: coupon.code, discountAmount: String(Number(coupon.discountAmount) || ""), minOrder: String(Number(coupon.minOrder) || 0), expiryDate: coupon.expiryDate || "" }
    : { code: "", discountAmount: "", minOrder: "", expiryDate: indiaDay(30) };
  // An ended coupon can be opened as it is; its old last day is only refused when it is saved
  const form = useCheckedForm(start, couponProblems);
  const { set, field, values } = form;
  const problems = couponProblems(values);
  const reads = !problems.discountAmount && !problems.minOrder && !problems.expiryDate ? couponFacts({ ...values, isActive: true }) : null;

  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (good) send({ code: good.code.trim(), discountAmount: Number(good.discountAmount), minOrder: Number(good.minOrder), expiryDate: good.expiryDate });
  };
  return (
    <form id={id} ref={form.formRef} onSubmit={submit} noValidate className="space-y-5">
      <Field
        label="Code" {...field("code")} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="e.g. NEWYEAR200" hint="Customers type this at checkout."
        onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 20))}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Discount" prefix="₹" {...field("discountAmount")} type="text" inputMode="decimal" autoComplete="off" placeholder="200" onChange={(e) => set("discountAmount", digits(e.target.value))} />
        <Field label="Smallest order" prefix="₹" {...field("minOrder")} type="text" inputMode="decimal" autoComplete="off" placeholder="5000" hint="Material only. 0 for none." onChange={(e) => set("minOrder", digits(e.target.value))} />
      </div>
      <Field label="Last day" optional {...field("expiryDate")} type="date" min={indiaDay()} hint="It works until the end of this day. Leave it empty for no end." />
      {reads && <p className="rounded-xl bg-cement-50 px-4 py-3 text-[15px] leading-snug text-slate-700">{values.code.trim() || "The code"} gives <strong className="font-semibold text-navy-950">{reads.worth}</strong>, {reads.ends}.</p>}
    </form>
  );
}

/** The discount codes customers can type at checkout. say(text) shows what was done. */
export default function CouponsTab({ say }) {
  const { coupons, addCoupon, updateCoupon, toggleCouponActive, removeCoupon } = useAdmin();
  const { showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [editing, setEditing] = useState(null); // a coupon, or {} for a new one

  const save = async (values) => {
    if (editing.id) await updateCoupon(editing.id, values);
    else await addCoupon(values);
    say(editing.id ? "Saved." : `Customers can use ${values.code} now.`);
    setEditing(null);
  };
  const toggle = async (coupon) => {
    if (await run(`toggle ${coupon.id}`, () => toggleCouponActive(coupon))) say(coupon.isActive === false ? `${coupon.code} works again.` : `${coupon.code} is switched off.`);
  };
  const remove = (coupon) =>
    showConfirm({
      title: `Delete ${coupon.code}?`,
      message: "Customers can't use it any more. Orders that used it stay as they are.",
      type: "error",
      confirmText: "Delete",
      cancelText: "Keep",
      onConfirm: async () => {
        if (await run(`delete ${coupon.id}`, () => removeCoupon(coupon), "Not deleted")) say(`${coupon.code} is deleted.`);
      },
    });
  const addButton = <Button size="sm" onClick={() => setEditing({})}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add coupon</Button>;

  return (
    <div>
      <PageHeader title="Coupons" subtitle="Codes that take a fixed amount off an order." actions={coupons.length > 0 && addButton} />
      <Card className="overflow-hidden">
        {coupons.length === 0 ? (
          <EmptyState icon={TagIcon} title="No coupons" description="Add a code, such as NEWYEAR200, and share it with your customers." action={addButton} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {coupons.map((coupon) => {
              const { worth, ends, state } = couponFacts(coupon);
              return (
                <StaffRow key={coupon.id} testId="coupon-row" name={coupon.code} icon={<TagIcon className="h-5 w-5" />} status={LOOK[state]} about={`${worth}, ${ends}`}>
                  <RowButton onClick={() => setEditing(coupon)} aria-label={`Edit ${coupon.code}`}>{state === "ended" ? "Set a new end" : "Edit"}</RowButton>
                  {state !== "ended" && (
                    <RowButton tone={state === "live" ? "quiet" : "good"} disabled={busy !== null} working={busy === `toggle ${coupon.id}`} onClick={() => toggle(coupon)}>{state === "live" ? "Switch off" : "Switch on"}</RowButton>
                  )}
                  <RowButton tone="delete" disabled={busy !== null} working={busy === `delete ${coupon.id}`} onClick={() => remove(coupon)} aria-label={`Delete ${coupon.code}`}>Delete</RowButton>
                </StaffRow>
              );
            })}
          </ul>
        )}
      </Card>
      {editing && (
        <FormSheet title={editing.id ? editing.code : "Add a coupon"} subtitle={editing.id ? "Edit coupon" : undefined} action={editing.id ? "Save changes" : "Add coupon"} fullHeightMobile={false} onSend={save} onClose={() => setEditing(null)}>
          {(wired) => <CouponForm {...wired} coupon={editing.id ? editing : null} />}
        </FormSheet>
      )}
    </div>
  );
}
