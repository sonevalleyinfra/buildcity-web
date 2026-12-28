import { useEffect } from "react";

const SITE = "BuildCity";
const HOME_TITLE = "BuildCity - Construction Materials Direct to Site"; // as in index.html

/** The browser tab's title while this page is open, e.g. "Cement | BuildCity" */
export default function usePageTitle(title) {
  useEffect(() => {
    if (!title) return undefined;
    document.title = `${title} | ${SITE}`;
    return () => {
      document.title = HOME_TITLE;
    };
  }, [title]);
}
