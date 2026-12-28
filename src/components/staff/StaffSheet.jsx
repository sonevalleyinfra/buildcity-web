import { useState } from "react";
import { Button, Field } from "../../pages/vendor/ui/primitives";
import tenDigits from "../../utils/tenDigits";
import FormSheet from "../ui/FormSheet";
import useCheckedForm from "../ui/useCheckedForm";
import { staffProblems, staffStart } from "./staffCheck";

function Form({ id, send, kind, person, regions, districtName }) {
  const isShop = kind === "shop";
  const isNew = !person;
  // A shop stays in the district it was registered for; a rep can move
  const asksDistrict = Boolean(regions) && (isNew || !isShop);
  const asksCommission = Boolean(regions) && isShop;
  const form = useCheckedForm(staffStart(kind, person), (values) => staffProblems(values, { kind, isNew, asksDistrict, asksCommission }));
  const { field, set } = form;
  const [isShown, setIsShown] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (good) send(Object.fromEntries(Object.entries(good).map(([name, value]) => [name, String(value).trim()])));
  };
  return (
    <form id={id} ref={form.formRef} onSubmit={submit} noValidate className="space-y-5">
      {isShop ? (
        <>
          <Field label="Shop name" {...field("shopName")} autoComplete="off" autoCapitalize="words" placeholder="Shree Cement and Steel" hint="Customers see this name." />
          <Field label="Owner's name" {...field("ownerName")} autoComplete="off" autoCapitalize="words" />
        </>
      ) : (
        <Field label="Name" {...field("name")} autoComplete="off" autoCapitalize="words" />
      )}
      <Field
        label="Mobile number" prefix="+91" {...field("phone")} type="tel" inputMode="numeric" autoComplete="off" onChange={(e) => set("phone", tenDigits(e.target.value))}
        hint={isShop ? "The shop signs in with this number. Customers and the district team call it." : "For signing in."}
      />
      {asksDistrict ? (
        <Field label="District" {...field("regionId")}>
          <option value="">Choose the district</option>
          {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Field>
      ) : (
        <Field label="District" name="district" value={districtName || person?.regionName || ""} readOnly tabIndex={-1} className="opacity-70" />
      )}
      <Field
        label={isNew ? "Password" : "New password"} optional={!isNew} {...field("password")} type={isShown ? "text" : "password"} autoComplete="new-password"
        hint={isNew ? `At least 8 characters. Tell it to the ${isShop ? "owner" : "rep"}; it can't be looked up later.` : "Leave this empty to keep the present one."}
        action={<Button variant="secondary" onClick={() => setIsShown((on) => !on)} aria-pressed={isShown} className="min-h-12 w-[4.5rem] shrink-0">{isShown ? "Hide" : "Show"}</Button>}
      />
      {asksCommission && <Field label="Commission" {...field("commissionRate")} type="text" inputMode="decimal" autoComplete="off" suffix="%" hint="For your records. Orders don't use it yet." />}
    </form>
  );
}

/**
 * Add or change a shop (kind "shop") or a district rep (kind "rep"). person: the one to change, left out for a new one.
 * regions: given to the admin, who picks the district and sets the commission; a rep adds shops to districtName only.
 * onSend(values) saves and closes the sheet; "password" is empty when it stays as it is.
 */
export default function StaffSheet({ kind, person, regions, districtName, onSend, onClose }) {
  const what = kind === "shop" ? "vendor" : "district rep";
  return (
    <FormSheet
      title={person ? person.shopName || person.name : `Add ${what}`} subtitle={person ? `Edit ${what}` : undefined}
      action={person ? "Save changes" : `Add ${what}`} note={person || kind !== "shop" ? undefined : "The shop can sign in and add products straight away."} onSend={onSend} onClose={onClose}
    >
      {(wired) => <Form {...wired} kind={kind} person={person} regions={regions} districtName={districtName} />}
    </FormSheet>
  );
}
