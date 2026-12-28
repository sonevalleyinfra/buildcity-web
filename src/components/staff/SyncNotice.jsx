import { useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { Button, Spinner } from "../../pages/vendor/ui/primitives";
import { AlertIcon } from "../ui/Icons";

/** Stands above a dashboard while its data can't be loaded. It is tried again by itself; the button only does it now. */
export default function SyncNotice() {
  const { syncFailed, retrySync } = useAdmin();
  const [isTrying, setIsTrying] = useState(false);
  if (!syncFailed) return null;
  const retry = async () => {
    setIsTrying(true);
    await retrySync();
    setIsTrying(false);
  };
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3.5 text-sm leading-snug text-amber-950 ring-1 ring-inset ring-amber-600/20 sm:px-5">
      <p className="flex min-w-0 flex-[1_1_16rem] items-start gap-2.5"><AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />The latest shops and products couldn&apos;t be loaded. What you see may be old or missing.</p>
      <Button variant="secondary" size="sm" disabled={isTrying} onClick={retry}>{isTrying && <Spinner />}Try again</Button>
    </div>
  );
}
