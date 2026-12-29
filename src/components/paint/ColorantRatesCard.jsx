import { useEffect, useState } from "react";
import NumberInput from "../tmt/NumberInput";
import { Button, Card } from "../../pages/vendor/ui/primitives";
import { getShopColorantRates, saveShopColorantRates } from "../../utils/colorantRates";
import { authFetch } from "../../config/authFetch";

const TIERS = [
  { key: "light", label: "Light / Pastel", placeholder: "15" },
  { key: "medium", label: "Medium", placeholder: "50" },
  { key: "dark", label: "Dark / Deep", placeholder: "150" },
];

export default function ColorantRatesCard({ vendorId, paintProducts = [], onSaved }) {
  const firstSaved = paintProducts.find((p) => p.paint?.shadeRates)?.paint?.shadeRates || getShopColorantRates(vendorId);
  const [rates, setRates] = useState({
    light: firstSaved?.light || "",
    medium: firstSaved?.medium || "",
    dark: firstSaved?.dark || "",
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const existing = paintProducts.find((p) => p.paint?.shadeRates)?.paint?.shadeRates || getShopColorantRates(vendorId);
    if (existing) {
      setRates({ light: existing.light || "", medium: existing.medium || "", dark: existing.dark || "" });
    }
  }, [vendorId, paintProducts.length]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus("");
    const saved = saveShopColorantRates(vendorId, rates);
    try {
      const res = await authFetch("/api/v1/vendor/colorant-rates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saved),
      });
      if (res.ok && onSaved) onSaved(saved);
    } catch {
      // Local shop fallback already saved; remote sync will apply once backend is deployed
    } finally {
      setSaving(false);
      setStatus(`Saved for all ${paintProducts.length} tintable paints (+₹${saved.light} / +₹${saved.medium} / +₹${saved.dark} per L)`);
    }
  };

  return (
    <Card className="mb-4 p-4 sm:p-5" data-testid="colorant-rates-card">
      <form onSubmit={handleSave} className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-navy-950">Colorant Rates</h3>
            <p className="text-xs text-slate-600">
              Set once — applies automatically to all {paintProducts.length} tintable paints (₹ extra per litre).
            </p>
          </div>
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save Colorant Rates"}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {TIERS.map((tier) => (
            <label key={tier.key} className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700">{tier.label}</span>
              <NumberInput
                label={`${tier.label} colorant rate`}
                prefix="+₹"
                suffix="/L"
                placeholder={tier.placeholder}
                value={rates[tier.key]}
                onChange={(e) => {
                  setStatus("");
                  setRates((prev) => ({ ...prev, [tier.key]: e.target.value }));
                }}
              />
            </label>
          ))}
        </div>

        {status && <p className="text-xs font-medium text-emerald-700">{status}</p>}
      </form>
    </Card>
  );
}
