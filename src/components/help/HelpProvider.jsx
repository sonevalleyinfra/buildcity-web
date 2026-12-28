import { useCallback, useState } from "react";
import HelpSheet from "./HelpSheet";
import { HelpContext } from "./useHelp";

/** Holds the help sheet, so any page can open it with useHelp() */
export default function HelpProvider({ children }) {
  const [open, setOpen] = useState(false);
  const openHelp = useCallback(() => setOpen(true), []);
  return (
    <HelpContext.Provider value={openHelp}>
      {children}
      <HelpSheet open={open} onClose={() => setOpen(false)} />
    </HelpContext.Provider>
  );
}
