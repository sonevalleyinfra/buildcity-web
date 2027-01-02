import { Field } from "../../vendor/ui/primitives";

const TILE_USES = ["Floor", "Wall", "Both"];
const TRAP_TYPES = ["S-Trap", "P-Trap"];
const FLUSH_TYPES = ["Single Flush", "Dual Flush 3/6L", "Rimless"];
const MOUNTING_TYPES = ["Wall Hung", "Floor", "Counter", "Concealed", "Exposed"];
const FAUCET_MATERIALS = ["Brass", "SS", "ABS / PTMT"];
const WIRE_CORES = ["Single Core", "2 Core", "3 Core", "4 Core"];
const WIRE_COLOURS = ["Red", "Black", "Blue", "Green", "Yellow"];
const MODULES = ["1M", "2M", "3M", "4M", "6M", "8M", "8M Long", "8M Sqr", "12M", "16M", "18M"];
const MCB_MODULES = ["1M", "2M", "3M", "4M", "6M", "8M", "12M", "16M", "18M"];
const SWITCH_WAYS = ["1 Way", "2 Way"];
const SWITCH_INDICATORS = ["With Indicator", "Without Indicator"];
const SOCKET_PINS = ["2 Pin", "3 Pin", "5 Pin", "6A/16A Multi"];
const MODULAR_COLOURS = ["White", "Ice White", "Classic White", "Charcoal Grey", "Pearl Champagne", "Black"];
const MCB_POLES = ["SP (1P)", "DP (2P)", "TP (3P)", "TPN (4P)"];
const MCB_CURVES = ["B Curve", "C Curve", "D Curve"];
const LIGHT_CCTS = ["Warm White", "Neutral White", "Cool White", "3-in-1 CCT"];
const LIGHT_SHAPES = ["Round", "Square", "Linear"];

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

function ChipRow({ label, options, value, multiple = false, onPick }) {
  const selected = multiple ? (Array.isArray(value) ? value : value ? [value] : []) : [];
  const isOn = (option) => (multiple ? selected.includes(option) : value === option);
  const toggle = (option) => {
    if (!multiple) return onPick(value === option ? "" : option);
    const next = selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option];
    onPick(next);
  };
  return (
    <div>
      <span className="block text-[13px] font-medium text-slate-700">{label}</span>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={isOn(option)}
            onClick={() => toggle(option)}
            className={`min-h-9 cursor-pointer rounded-lg px-3 text-[13px] font-medium transition-colors ${
              isOn(option) ? "bg-navy-950 text-white" : "bg-cement-100 text-slate-700 hover:bg-cement-200"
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
        <ChipRow
          label="Mounting (optional)"
          options={MOUNTING_TYPES}
          value={packs.mounting || ""}
          onPick={(mounting) => onPatch({ mounting })}
        />
      </div>
    );
  }

  if (spec.faucetFields) {
    return (
      <div className="grid gap-4 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/80 sm:grid-cols-2">
        <ChipRow
          label="Mounting (optional)"
          options={MOUNTING_TYPES}
          value={packs.mounting || ""}
          onPick={(mounting) => onPatch({ mounting })}
        />
        <ChipRow
          label="Material (optional)"
          options={FAUCET_MATERIALS}
          value={packs.material || ""}
          onPick={(material) => onPatch({ material })}
        />
      </div>
    );
  }

  if (spec.wireFields) {
    return (
      <div className="grid gap-4 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/80 sm:grid-cols-2">
        <ChipRow label="Core (optional)" options={WIRE_CORES} value={packs.wireCore || ""} onPick={(wireCore) => onPatch({ wireCore })} />
        <ChipRow label="Colour (optional)" options={WIRE_COLOURS} value={packs.colour || ""} onPick={(colour) => onPatch({ colour })} />
      </div>
    );
  }

  if (spec.modularFields) {
    const savedGrades = Array.isArray(packs.availableGrades) ? packs.availableGrades : [];
    const currentModules = Array.isArray(packs.moduleSizes)
      ? packs.moduleSizes
      : [...new Set([...(packs.moduleSize ? [packs.moduleSize] : []), ...savedGrades.filter((g) => MODULES.includes(g))])];
    const currentWays = Array.isArray(packs.switchWays)
      ? packs.switchWays
      : [...new Set([...(packs.switchWay ? [packs.switchWay] : []), ...savedGrades.filter((g) => SWITCH_WAYS.includes(g))])];
    return (
      <div className="grid gap-4 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/80 sm:grid-cols-2">
        <ChipRow
          label="Module Size (pick 1 or more for separate price)"
          options={MODULES}
          multiple
          value={currentModules}
          onPick={(nextModules) => {
            const otherGrades = savedGrades.filter((g) => !MODULES.includes(g));
            onPatch({
              moduleSizes: nextModules,
              moduleSize: nextModules.join(", "),
              availableGrades: [...otherGrades, ...nextModules],
            });
          }}
        />
        <ChipRow
          label="Way (pick 1 or both for separate price)"
          options={SWITCH_WAYS}
          multiple
          value={currentWays}
          onPick={(nextWays) => {
            const otherGrades = savedGrades.filter((g) => !SWITCH_WAYS.includes(g));
            onPatch({
              switchWays: nextWays,
              switchWay: nextWays.join(", "),
              availableGrades: [...otherGrades, ...nextWays],
            });
          }}
        />
        <ChipRow label="Indicator (optional)" options={SWITCH_INDICATORS} value={packs.indicator || ""} onPick={(indicator) => onPatch({ indicator })} />
        <ChipRow label="Socket Pin Type (optional)" options={SOCKET_PINS} value={packs.pinType || ""} onPick={(pinType) => onPatch({ pinType })} />
        <ChipRow label="Colour (optional)" options={MODULAR_COLOURS} value={packs.colour || ""} onPick={(colour) => onPatch({ colour })} />
      </div>
    );
  }

  if (spec.mcbFields) {
    const savedGrades = Array.isArray(packs.availableGrades) ? packs.availableGrades : [];
    const currentModules = Array.isArray(packs.moduleSizes)
      ? packs.moduleSizes
      : [...new Set([...(packs.moduleSize ? [packs.moduleSize] : []), ...savedGrades.filter((g) => MCB_MODULES.includes(g))])];
    return (
      <div className="grid gap-4 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/80 sm:grid-cols-2">
        <ChipRow
          label="Module Size (pick 1 or more for separate price)"
          options={MCB_MODULES}
          multiple
          value={currentModules}
          onPick={(nextModules) => {
            const otherGrades = savedGrades.filter((g) => !MCB_MODULES.includes(g));
            onPatch({
              moduleSizes: nextModules,
              moduleSize: nextModules.join(", "),
              availableGrades: [...otherGrades, ...nextModules],
            });
          }}
        />
        <ChipRow label="Pole (optional)" options={MCB_POLES} value={packs.pole || ""} onPick={(pole) => onPatch({ pole })} />
        <ChipRow label="Curve (optional)" options={MCB_CURVES} value={packs.curve || ""} onPick={(curve) => onPatch({ curve })} />
      </div>
    );
  }

  if (spec.lightingFields) {
    return (
      <div className="grid gap-4 rounded-xl bg-slate-50/80 p-4 ring-1 ring-slate-200/80 sm:grid-cols-2">
        <ChipRow label="Light Colour / CCT (optional)" options={LIGHT_CCTS} value={packs.cct || ""} onPick={(cct) => onPatch({ cct })} />
        <ChipRow label="Shape (optional)" options={LIGHT_SHAPES} value={packs.shape || ""} onPick={(shape) => onPatch({ shape })} />
      </div>
    );
  }

  return null;
}
