import { useState } from "react";
import StaffRow, { RowButton } from "../../../components/staff/StaffRow";
import FormSheet from "../../../components/ui/FormSheet";
import { MapIcon } from "../../../components/ui/Icons";
import useCheckedForm from "../../../components/ui/useCheckedForm";
import { useAdmin } from "../../../context/AdminContext";
import { useAlert } from "../../../context/AlertContext";
import { districtFee } from "../../../utils/orderTotals";
import { countLabel, rupees } from "../../../utils/priceDisplay";
import useSaveAction from "../../../utils/useSaveAction";
import { PlusIcon } from "../../vendor/ui/icons";
import { Button, Card, EmptyState, Field, PageHeader, Spinner, Switch } from "../../vendor/ui/primitives";

const onlyDigits = (typed) => typed.replace(/\D/g, "").slice(0, 7);

function DistrictForm({ id, send, district }) {
  const form = useCheckedForm({ name: district?.name || "", fee: district ? String(districtFee(district)) : "" }, ({ name, fee }) => ({
    name: name.trim() ? "" : "Enter the name of the district.",
    fee: fee === "" ? "Enter the delivery charge. 0 for free delivery." : "",
  }));
  const submit = (e) => {
    e.preventDefault();
    const good = form.check();
    if (good) send({ name: good.name.trim(), baseDeliveryCharge: Number(good.fee) });
  };
  return (
    <form id={id} ref={form.formRef} onSubmit={submit} noValidate className="space-y-5">
      <Field label="District" {...form.field("name")} autoComplete="off" autoCapitalize="words" placeholder="e.g. Varanasi" hint="Customers choose it from a list." />
      <Field
        label="Delivery charge" prefix="₹" {...form.field("fee")} type="text" inputMode="numeric" autoComplete="off" onChange={(e) => form.set("fee", onlyDigits(e.target.value))}
        hint="For each shop in an order. 0 for free delivery. TMT, sand and gitti have the shop's own charge."
      />
    </form>
  );
}

function FreeDelivery({ say }) {
  const { walletSettings, updateWalletSettings } = useAdmin();
  const { busy, run } = useSaveAction();
  const saved = { on: walletSettings.freeDeliveryEnabled !== false, from: String(Number(walletSettings.freeDeliveryMinAmount ?? 2000)) };
  const [draft, setDraft] = useState(null);
  const { on, from } = draft || saved;
  const isChanged = on !== saved.on || (on && from !== saved.from);

  const save = async (e) => {
    e.preventDefault();
    if (on && from === "") return;
    if (!(await run("free", () => updateWalletSettings({ freeDeliveryEnabled: on, ...(on && { freeDeliveryMinAmount: Number(from) }) })))) return;
    setDraft(null);
    say(!on ? "Saved. Every order pays the district's charge." : Number(from) > 0 ? `Saved. Orders from ₹${rupees(from)} are delivered free.` : "Saved. Every order is delivered free.");
  };
  return (
    <Card className="mb-4 p-4 sm:p-5">
      <form onSubmit={save} noValidate>
        <Switch label="Free delivery for larger orders" hint="Counts what isn't TMT, sand or gitti: those have the shop's own charge." checked={on} onChange={(next) => setDraft({ on: next, from })} />
        {(on || isChanged) && (
          <div className="mt-4 flex flex-wrap items-start gap-3">
            {on && (
              <Field
                label="Free from" prefix="₹" value={from} type="text" inputMode="numeric" autoComplete="off" onChange={(e) => setDraft({ on, from: onlyDigits(e.target.value) })}
                error={from === "" ? "Enter an amount. 0 makes every order free." : undefined} className="w-full sm:w-64"
              />
            )}
            {isChanged && <Button type="submit" disabled={busy !== null} className={`min-h-12 px-6 max-sm:w-full ${on ? "sm:mt-[1.625rem]" : ""}`}>{busy ? <><Spinner /> Saving</> : "Save"}</Button>}
          </div>
        )}
      </form>
    </Card>
  );
}

/** The districts BuildCity delivers to, what delivery costs there, and from which amount it is free */
export default function DistrictsTab({ say }) {
  const { regions, vendors, addRegion, updateRegion, toggleRegionActive, removeRegion } = useAdmin();
  const { showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [editing, setEditing] = useState(null); // a district, or {} for a new one

  const save = async (values) => {
    if (editing.id) await updateRegion(editing.id, values);
    else await addRegion(values);
    say(editing.id ? "Saved." : `${values.name} is open. Customers can choose it now.`);
    setEditing(null);
  };
  const toggle = async (district) => {
    const isOpen = district.isActive !== false;
    if (await run(`toggle ${district.id}`, () => toggleRegionActive(district))) say(isOpen ? `${district.name} is closed. Customers can't choose it now.` : `${district.name} is open.`);
  };
  const remove = (district) =>
    showConfirm({
      title: `Delete ${district.name}?`,
      message: "This works only while no shop, district rep, listing or customer address uses it. To stop deliveries, close it instead.",
      type: "error",
      confirmText: "Delete",
      cancelText: "Keep",
      onConfirm: async () => {
        if (await run(`delete ${district.id}`, () => removeRegion(district), "Not deleted")) say(`${district.name} is deleted.`);
      },
    });
  const addButton = <Button size="sm" onClick={() => setEditing({})}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add district</Button>;

  return (
    <div>
      <PageHeader title="Districts" subtitle="Where BuildCity delivers, and what delivery costs there." actions={regions.length > 0 && addButton} />
      <FreeDelivery say={say} />
      <Card className="overflow-hidden">
        {regions.length === 0 ? (
          <EmptyState icon={MapIcon} title="No districts yet" description="Customers can order only in a district that is open." action={addButton} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {regions.map((district) => {
              const isOpen = district.isActive !== false;
              const fee = districtFee(district);
              const shops = vendors.filter((v) => v.regionId === district.id).length;
              return (
                <StaffRow
                  key={district.id} name={district.name} testId="district-row" status={isOpen ? { label: "Open", tone: "good" } : { label: "Closed", tone: "off" }}
                  about={[fee > 0 ? `Delivery ₹${rupees(fee)}` : "Free delivery", shops > 0 ? countLabel(shops, "shop") : "no shops yet"].join(", ")}
                >
                  <RowButton onClick={() => setEditing(district)} aria-label={`Edit ${district.name}`}>Edit</RowButton>
                  <RowButton tone={isOpen ? "quiet" : "good"} disabled={busy !== null} working={busy === `toggle ${district.id}`} onClick={() => toggle(district)}>{isOpen ? "Close" : "Open"}</RowButton>
                  <RowButton tone="delete" disabled={busy !== null} working={busy === `delete ${district.id}`} onClick={() => remove(district)} aria-label={`Delete ${district.name}`}>Delete</RowButton>
                </StaffRow>
              );
            })}
          </ul>
        )}
      </Card>
      {editing && (
        <FormSheet title={editing.id ? editing.name : "Add a district"} subtitle={editing.id ? "Edit district" : undefined} action={editing.id ? "Save changes" : "Add district"} fullHeightMobile={false} onSend={save} onClose={() => setEditing(null)}>
          {(wired) => <DistrictForm {...wired} district={editing.id ? editing : null} />}
        </FormSheet>
      )}
    </div>
  );
}
