import { useId, useRef, useState } from "react";
import { useAlert } from "../../context/AlertContext";
import { Button, Sheet, Spinner } from "../../pages/vendor/ui/primitives";

/**
 * A sheet with one form. It stays open with all that was typed until saving has worked, says beside the buttons what
 * went wrong, and asks before typed text is thrown away.
 * children({ id, send, say }): a <form id={id}> that calls send(value) with what is to be saved, or say("…") to show a
 * problem beside the buttons. onSend(value) saves and closes the sheet; the message of an Error it throws is shown.
 * action: the button; note: a line under it; losing: what is lost when leaving ("What you typed for …").
 */
export default function FormSheet({ action, note, losing = "What you typed", onSend, onClose, children, ...sheet }) {
  const id = useId();
  const { showConfirm } = useAlert();
  const isTouched = useRef(false);
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState("");

  const close = () => {
    if (isSending) return false;
    if (!isTouched.current) return onClose();
    showConfirm({ title: "Leave without saving?", message: `${losing} will be lost.`, confirmText: "Leave", cancelText: "Keep editing", onConfirm: onClose });
    return false;
  };
  const send = async (value) => {
    if (isSending) return;
    setProblem("");
    setIsSending(true);
    try {
      await onSend(value);
    } catch (err) {
      if (!err.cancelled) setProblem(`Not saved. ${err.message || "Please try again."}`);
      setIsSending(false);
    }
  };

  return (
    <Sheet
      fullHeightMobile {...sheet} onClose={close}
      footer={
        <>
          {problem && <p role="alert" className="mb-3 text-sm font-medium leading-snug text-rose-700">{problem}</p>}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={close} className="min-h-12 px-5">Cancel</Button>
            <Button type="submit" form={id} disabled={isSending} className="min-h-12 flex-1 text-[15px]">
              {isSending ? <><Spinner /> Saving</> : action}
            </Button>
          </div>
          {note && <p className="mt-2.5 text-center text-[13px] text-slate-600">{note}</p>}
        </>
      }
    >
      <div data-form-sheet className="space-y-4 px-4 py-5 sm:px-5" onChange={() => (isTouched.current = true)}>{children({ id, send, say: setProblem })}</div>
    </Sheet>
  );
}
