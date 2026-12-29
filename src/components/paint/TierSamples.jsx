import { findShade } from "../../data/paintShades";

const SAMPLES = {
  light: ["NN 9000", "YY 1517", "RR 3067", "BB 5072"],
  medium: ["YR 2025", "RR 3068", "BB 5010", "BG 6106"],
  dark: ["YR 2084", "RR 3053", "PP 4180", "BB 5046"],
};

/** What we mean by a light, medium or dark colour */
export default function TierSamples({ tier }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {SAMPLES[tier].map((code) => <span key={code} style={{ backgroundColor: findShade(code).hex }} className="h-5 w-5 rounded-md ring-1 ring-inset ring-navy-950/10" />)}
    </span>
  );
}
