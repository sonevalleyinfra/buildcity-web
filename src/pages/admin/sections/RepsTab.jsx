import StaffRow, { RowButton } from "../../../components/staff/StaffRow";
import { PinIcon } from "../../../components/ui/Icons";
import { useAdmin } from "../../../context/AdminContext";
import { useAlert } from "../../../context/AlertContext";
import { countLabel } from "../../../utils/priceDisplay";
import useSaveAction from "../../../utils/useSaveAction";
import { ProductRowSkeleton } from "../../../components/listing/ListingParts";
import { PlusIcon } from "../../vendor/ui/icons";
import { Button, Card, EmptyState, PageHeader } from "../../vendor/ui/primitives";

/** The district reps: who looks after which district. onAdd() and onEdit(rep) open the form; say(text) shows what was done. */
export default function RepsTab({ onAdd, onEdit, say }) {
  const { drs, vendors, products, productsLoading, toggleDrActive, removeDr } = useAdmin();
  const { showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const isHere = (rep) => (x) => x.regionId === rep.regionId;

  const toggle = async (rep) => {
    if (await run(`toggle ${rep.id}`, () => toggleDrActive(rep))) say(rep.status === "ACTIVE" ? `${rep.name} can't sign in now.` : `${rep.name} can sign in again.`);
  };
  const remove = (rep) =>
    showConfirm({
      title: "Delete this district rep?",
      message: `${rep.name} (${rep.phone}) can't sign in any more. The shops in ${rep.regionName} stay as they are.`,
      type: "error",
      confirmText: "Delete",
      cancelText: "Keep",
      onConfirm: async () => {
        if (await run(`delete ${rep.id}`, () => removeDr(rep.id), "Not deleted")) say(`${rep.name} is deleted.`);
      },
    });
  const addButton = <Button size="sm" onClick={onAdd}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add district rep</Button>;

  return (
    <div>
      <PageHeader title="District reps" subtitle="They bring in shops and check listings in their district." actions={drs.length > 0 && addButton} />
      <Card className="overflow-hidden">
        {productsLoading && drs.length === 0 ? (
          <div className="divide-y divide-slate-100">{[0, 1].map((n) => <ProductRowSkeleton key={n} />)}</div>
        ) : drs.length === 0 ? (
          <EmptyState icon={PinIcon} title="No district reps yet" description="Add a rep for a district. Until then you approve its shops and listings yourself." action={addButton} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {drs.map((rep) => {
              const isActive = rep.status === "ACTIVE";
              return (
                <StaffRow
                  key={rep.id} name={rep.name} phone={rep.phone} status={isActive ? { label: "Active", tone: "good" } : { label: "Can't sign in", tone: "off" }}
                  about={[rep.regionName, countLabel(vendors.filter(isHere(rep)).length, "shop"), countLabel(products.filter(isHere(rep)).length, "product")].filter(Boolean).join(", ")}
                >
                  <RowButton onClick={() => onEdit(rep)} aria-label={`Edit ${rep.name}`}>Edit</RowButton>
                  <RowButton tone={isActive ? "quiet" : "good"} disabled={busy !== null} working={busy === `toggle ${rep.id}`} onClick={() => toggle(rep)}>{isActive ? "Deactivate" : "Activate"}</RowButton>
                  <RowButton tone="delete" disabled={busy !== null} working={busy === `delete ${rep.id}`} onClick={() => remove(rep)} aria-label={`Delete ${rep.name}`} className="max-lg:col-span-2">Delete</RowButton>
                </StaffRow>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
