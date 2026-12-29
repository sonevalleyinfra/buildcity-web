import { Button } from "../../pages/vendor/ui/primitives";
import { BellIcon } from "../ui/Icons";

/** Stands above a dashboard in the partner app while the phone keeps back its messages (usePhoneMessages.js) */
export default function MessagesOff({ state, turnOn }) {
  if (state === "on") return null;
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3.5 text-sm leading-snug text-amber-950 ring-1 ring-inset ring-amber-600/20 sm:px-5">
      <p className="flex min-w-0 flex-[1_1_14rem] items-start gap-2.5">
        <BellIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <span className="font-semibold">Messages are off on this phone.</span>{" "}
          {state === "settings" ? "Open the phone's Settings, then Apps, BuildCity Partner, Notifications, and switch them on." : "It won't ring when an order comes in."}
        </span>
      </p>
      {state === "off" && <Button variant="secondary" size="sm" onClick={turnOn}>Turn on</Button>}
    </div>
  );
}
