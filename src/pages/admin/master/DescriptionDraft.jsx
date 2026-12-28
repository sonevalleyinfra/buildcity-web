import { useState } from "react";
import { saveToServer } from "../../../config/saveToServer";
import { Button, Spinner } from "../../vendor/ui/primitives";

/**
 * A first text for the description, written by the AI from the facts in the form. It only fills the box: the admin reads
 * it, corrects it and saves the product, or takes the old text back.
 */
export default function DescriptionDraft({ facts, text, onText }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null); // { text, isProblem, old }
  const write = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { description, missing } = await saveToServer("POST", "/api/v1/assistant/description", facts);
      if (description) {
        onText(description);
        setNote({ text: "Written by AI from the details above. Read it before you save.", old: text });
      } else setNote({ text: missing || "There is too little to write about yet. Fill in the brand and the type first.", isProblem: true });
    } catch (error) {
      setNote({ text: error.message, isProblem: true });
    }
    setBusy(false);
  };
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <Button variant="secondary" size="sm" onClick={write} disabled={busy}>
        {busy && <Spinner className="h-4 w-4" />}
        {busy ? "Writing…" : text.trim() ? "Write a new draft" : "Write a draft"}
      </Button>
      <p role="status" className={`min-w-0 flex-1 basis-48 text-[13px] leading-snug ${note?.isProblem ? "font-medium text-rose-700" : "text-slate-600"}`}>
        {note?.text}{" "}
        {note?.old?.trim() && (
          <button type="button" onClick={() => { onText(note.old); setNote(null); }} className="cursor-pointer font-semibold text-brand-700 underline underline-offset-2">
            Take the old text back
          </button>
        )}
      </p>
    </div>
  );
}
