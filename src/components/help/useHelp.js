import { createContext, useContext } from "react";

export const HelpContext = createContext(() => {});

/** openHelp(): the help sheet, from any shop page */
export const useHelp = () => useContext(HelpContext);
