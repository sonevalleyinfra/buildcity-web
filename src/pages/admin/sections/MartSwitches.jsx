import { useState } from "react";
import { MARTS } from "../../../config/marts";
import { useAdmin } from "../../../context/AdminContext";
import useSaveAction from "../../../utils/useSaveAction";
import { Button, Card, Field, Spinner, Switch } from "../../vendor/ui/primitives";

const MAX_MINIMUM = 50000; // the server's limit

function MartSwitch({ mart, say }) {
  const { updateMart } = useAdmin();
  const { busy, run } = useSaveAction();
  const { name, unit } = MARTS[mart.slug];
  const [draft, setDraft] = useState(null); // a minimum being typed
  const minimum = draft ?? String(mart.minQty);
  const isChanged = minimum !== String(mart.minQty);
  const amount = (n) => `${Number(n).toLocaleString("en-IN")} ${unit}`;
  const problem = Number(minimum) < 1 ? "Enter 1 or more." : Number(minimum) > MAX_MINIMUM ? `Enter ${MAX_MINIMUM.toLocaleString("en-IN")} or less.` : "";

  const flip = async (isActive) => {
    if (await run("flip", () => updateMart(mart.slug, { isActive }))) say(isActive ? `${name} is open.` : `${name} is closed. Customers see its products in their category.`);
  };
  const saveMinimum = async (e) => {
    e.preventDefault();
    if (problem || !(await run("minimum", () => updateMart(mart.slug, { minQty: Number(minimum) })))) return;
    setDraft(null);
    say(`Saved. Each shop's part of an order must reach ${amount(minimum)}.`);
  };
  return (
    <Card className="p-4 sm:p-5">
      <Switch
        label={name} checked={mart.isActive} onChange={flip}
        hint={`Its own page with rates by thickness. While it is on, each shop's part of an order must reach ${amount(mart.minQty)}.`}
      />
      {mart.isActive && (
        <form onSubmit={saveMinimum} noValidate className="mt-4 flex flex-wrap items-start gap-3">
          <Field
            label="Minimum order" suffix={unit} value={minimum} type="text" inputMode="numeric" autoComplete="off" disabled={busy !== null} className="w-full sm:w-64"
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 5))} error={problem || undefined}
          />
          {isChanged && <Button type="submit" disabled={busy !== null} className="min-h-12 px-6 max-sm:w-full sm:mt-[1.625rem]">{busy === "minimum" ? <><Spinner /> Saving</> : "Save"}</Button>}
        </form>
      )}
    </Card>
  );
}

/** The marts that can be switched on and off, with their minimum order (docs/rules.md 6.7). say(text) shows what was done. */
export default function MartSwitches({ say }) {
  const { marts } = useAdmin();
  return marts.filter((mart) => MARTS[mart.slug]).map((mart) => <MartSwitch key={mart.slug} mart={mart} say={say} />);
}
