import { useEffect } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

/**
 * The open tab of a partner or admin dashboard. It is kept in the address (?tab=products), so a refresh stays on it and
 * Back leads to the tab before. tabs: all of them; the first is the start.
 */
export default function useDashboardTab(tabs) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const asked = params.get("tab");
  const tab = tabs.includes(asked) ? asked : tabs[0];
  const cameFromTab = Boolean(state?.fromTab);

  const setTab = (next) => {
    if (next === tab) return;
    setParams(next === tabs[0] ? {} : { tab: next }, { state: { fromTab: true } });
    window.scrollTo(0, 0);
  };

  // In the apps, Android's Back button asks here first; without an answer it closes the app
  useEffect(() => {
    window.__buildcity_vendor_back_handler = () => {
      if (cameFromTab) navigate(-1);
      return cameFromTab;
    };
    return () => {
      window.__buildcity_vendor_back_handler = null;
    };
  }, [cameFromTab, navigate]);

  return [tab, setTab];
}
