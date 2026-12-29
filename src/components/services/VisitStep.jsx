import Button from "../Button";
import { AuthField, TextButton } from "../ui/AuthForm";
import Choices from "../ui/Choices";
import { ChevronDownIcon, WhatsAppIcon } from "../ui/Icons";
import { SITE_QUESTIONS, varanasiServiceAreas } from "../../data/servicesData";
import { useAddresses } from "../../context/AddressContext";
import tenDigits from "../../utils/tenDigits";
import { ANOTHER_AREA, VISIT_TIMES, visitDays } from "../../utils/serviceBooking";

/** Who the engineer meets, where and when. form: from useCheckedForm; onSend(values) once every field is good. */
export default function VisitStep({ service, form, onSend }) {
  const { field, values, set, check, formRef } = form;
  const { addresses } = useAddresses();
  const saved = addresses.find((a) => a.isDefault) || addresses[0];
  const questions = SITE_QUESTIONS.filter((q) => !q.only || q.only.includes(service.id));
  // A form left open overnight may hold a day that is over
  const days = visitDays();
  const { value: day } = days.find((d) => d.value === values.day) || days[0];
  const submit = (e) => {
    e.preventDefault();
    const visit = check();
    if (visit) onSend({ ...visit, day, fullName: visit.fullName.trim(), line: visit.line.trim(), note: visit.note.trim() });
  };
  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <AuthField label="Full name" autoComplete="name" autoCapitalize="words" maxLength={60} placeholder="e.g. Ramesh Kumar" {...field("fullName")} />
        <AuthField
          label="Mobile number" prefix="+91" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit mobile number"
          {...field("phone")} onChange={(e) => set("phone", tenDigits(e.target.value))}
        />
      </div>
      <AuthField
        label="Site address" rows={2} maxLength={300} autoComplete="street-address" placeholder="e.g. Plot No. 45, near Hanuman Temple"
        labelAction={saved?.street && saved.street !== values.line && <TextButton accent onClick={() => set("line", saved.street)}>Use my saved address</TextButton>}
        {...field("line")} onChange={(e) => set("line", e.target.value.replace(/\n/g, " "))}
      />
      <AuthField label="Area in Varanasi" {...field("place")}>
        <option value="" disabled>Choose the area</option>
        {varanasiServiceAreas.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.pincode})</option>)}
        <option value={ANOTHER_AREA}>Another area</option>
      </AuthField>
      <Choices layout="row" legend="Day of the visit" value={day} onChange={(next) => set("day", next)} options={days} />
      <Choices layout="row" legend="Time" value={values.time} onChange={(time) => set("time", time)} options={VISIT_TIMES} />

      <details className="group border-y border-cement-200">
        <summary className="flex min-h-14 cursor-pointer select-none items-center justify-between gap-3 text-[15px] font-semibold text-navy-950 [&::-webkit-details-marker]:hidden">
          <span>Tell the engineer more <span className="font-normal text-slate-600">(optional)</span></span>
          <ChevronDownIcon className="h-5 w-5 text-slate-500 transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <div className="grid gap-5 pb-5 pt-1 sm:grid-cols-2">
          {questions.map((q) => (
            <AuthField key={q.id} label={q.label} value={values.site[q.id] || ""} onChange={(e) => set("site", { ...values.site, [q.id]: e.target.value })}>
              <option value="">Not sure</option>
              {q.options.map((o) => <option key={o}>{o}</option>)}
            </AuthField>
          ))}
          <div className="sm:col-span-2">
            <AuthField label="Note" rows={2} maxLength={300} placeholder="e.g. Please call before you come" value={values.note} onChange={(e) => set("note", e.target.value)} />
          </div>
        </div>
      </details>

      <div>
        <Button type="submit"><WhatsAppIcon className="h-5 w-5" /> Send booking on WhatsApp</Button>
        <p className="mt-2.5 text-balance text-center text-[13px] leading-snug text-slate-600">WhatsApp opens with everything written. Press send there.</p>
      </div>
    </form>
  );
}
