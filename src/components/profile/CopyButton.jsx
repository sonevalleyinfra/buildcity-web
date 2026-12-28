import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "../ui/Icons";

/** Copies `text` and says so for a moment */
export default function CopyButton({ text, label, className = "" }) {
  const [state, setState] = useState(""); // "copied", or "failed" when the browser does not allow it
  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => setState(""), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  const Icon = state === "copied" ? CheckIcon : CopyIcon;
  return (
    <button
      type="button" onClick={copy} aria-label={state ? undefined : label}
      className={`inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors active:scale-[0.98] ${state === "copied" ? "bg-emerald-50 text-emerald-900" : "bg-cement-100 text-navy-950 hover:bg-cement-200"} ${className}`}
    >
      <Icon className="h-4 w-4 shrink-0" /> <span aria-live="polite">{{ copied: "Copied", failed: "Hold to copy" }[state] || "Copy"}</span>
    </button>
  );
}
