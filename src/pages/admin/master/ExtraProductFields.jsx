import { Field } from "../../vendor/ui/primitives";

const TILE_USES = ["Floor", "Wall", "Both"];
const TRAP_TYPES = ["S-Trap", "P-Trap"];
const FLUSH_TYPES = ["Single Flush", "Dual Flush", "Rimless"];

export function tileSqFtPerPiece(sizeStr) {
  const m = String(sizeStr || "").match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(ft|inch|in|cm|mm)?/i);
  if (!m) return 0;
  const w = Number(m[1]);
  const h = Number(m[2]);
  const unit = (m[3] || "ft").toLowerCase();
  if (!w || !h) return 0;
  if (unit === "ft") return w * h;
  if (unit === "inch" || unit === "in") return (w * h) / 144;
  if (unit === "cm") return (w * h) / 929.0304;
  if (unit === "mm") return (w * h) / 92903.04;
  return 0;
}

export function calcTileBoxCoverage(sizeStr, pieces) {
  const perPc = tileSqFtPerPiece(sizeStr);
  const count = Number(pieces);
  if (!perPc || !count || count <= 0) return "";
  return `${Number((perPc * count).toFixed(2))} Sq. Ft.`;
}

function ChipRow({ label, options, value, onPick }) {
  return (
    <div>
      <span className="block text-[13px] font-medium text-slate-700">{label}</span>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onPick(value === option ? "" : option)}
            className={`min-h-9 cursor-pointer rounded-lg px-3 text-[13px] font-medium transition-colors ${
              value === option ? "bg-navy-950 text-white" : "bg-cement-100 text-slate-700 hover:bg-cement-200"
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ExtraProductFields({ spec, customPacks, onPatch }) {
  const packs = customPacks || {};

  if (spec.tileBoxFields) {
    const pieces = packs.piecesPerBox || "";
    const autoCov = calcTileBoxCoverage(packs.tileSize, pieces);
    return (
      <div className="space-y-4 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/80">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Thickness"
            optional
            name="thickness"
            placeholder="e.g. 9 mm"
            value={packs.thickness || ""}
            onChange={(e) => onPatch({ thickness: e.target.value })}
          />
          <Field
            label="Pieces per Box"
            optional
            name="piecesPerBox"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 4"
            value={pieces}
            onChange={(e) => {
              const val = e.target.value.replace(/[^\d]/g, "");
              const nextCov = calcTileBoxCoverage(packs.tileSize, val);
              onPatch({ piecesPerBox: val, ...(nextCov ? { coveragePerBox: nextCov } : {}) });
            }}
          />
          <Field
            label="Coverage per Box"
            optional
            name="coveragePerBox"
            placeholder={autoCov || "e.g. 16 Sq. Ft."}
            value={packs.coveragePerBox || ""}
            onChange={(e) => onPatch({ coveragePerBox: e.target.value })}
            hint={packs.tileSize ? `Auto from ${packs.tileSize} × pcs` : "Pick tile size & pcs"}
          />
        </div>
        <ChipRow
          label="Use (optional)"
          options={TILE_USES}
          value={packs.tileUse || ""}
          onPick={(tileUse) => onPatch({ tileUse })}
        />
      </div>
    );
  }

  if (spec.thicknessField) {
    return (
      <Field
        label="Thickness"
        optional
        name="thickness"
        placeholder="e.g. 18 mm"
        value={packs.thickness || ""}
        onChange={(e) => onPatch({ thickness: e.target.value })}
      />
    );
  }

  if (spec.sanitarywareFields) {
    return (
      <div className="grid gap-4 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/80 sm:grid-cols-2">
        <ChipRow
          label="Trap Type (optional)"
          options={TRAP_TYPES}
          value={packs.trapType || ""}
          onPick={(trapType) => onPatch({ trapType })}
        />
        <ChipRow
          label="Flush Type (optional)"
          options={FLUSH_TYPES}
          value={packs.flushType || ""}
          onPick={(flushType) => onPatch({ flushType })}
        />
      </div>
    );
  }

  return null;
}
