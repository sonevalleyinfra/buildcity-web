import Button from "../Button";
import FormError from "../auth/FormError";
import { AuthField } from "../ui/AuthForm";

const digits = (text, most) => text.replace(/\D/g, "").slice(0, most);

/**
 * Where to bring the material and whom to call there. The only address form in the shop: checkout, and saved addresses.
 * form: from useAddressForm(); onSave(address) gets it once every field is good; error: why the server refused.
 * quiet: the page has a more important button of its own.
 */
export default function AddressForm({ form, district, submitLabel, saving, error, onSave, quiet, children }) {
  const { field, set, check, formRef } = form;
  const submit = (e) => {
    e.preventDefault();
    const address = !saving && check();
    if (address) onSave(address);
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="@container space-y-4">
      <div className="grid gap-4 @lg:grid-cols-2">
        <AuthField label="Full name" autoComplete="name" autoCapitalize="words" maxLength={60} placeholder="e.g. Ramesh Kumar" {...field("fullName")} />
        <AuthField
          label="Mobile number" prefix="+91" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit mobile number"
          {...field("phone")} onChange={(e) => set("phone", digits(e.target.value, 10))}
        />
      </div>
      <AuthField
        label="Site address" rows={2} maxLength={300} autoComplete="street-address" placeholder="e.g. Plot No. 45, near Hanuman Temple, Lanka"
        hint="House or plot number, street, landmark and area. The driver finds you by this."
        {...field("line")} onChange={(e) => set("line", e.target.value.replace(/\n/g, " "))}
      />
      <div className="grid grid-cols-2 gap-4">
        <AuthField label="District" type="text" readOnly value={district} tabIndex={-1} />
        <AuthField
          label="Pincode" type="text" inputMode="numeric" autoComplete="postal-code" placeholder="6 digits"
          {...field("pincode")} onChange={(e) => set("pincode", digits(e.target.value, 6))}
        />
      </div>
      {children}
      <FormError>{error}</FormError>
      <Button type="submit" variant={quiet ? "outline" : "primary"} loading={saving}>{saving ? "Saving…" : submitLabel}</Button>
    </form>
  );
}
