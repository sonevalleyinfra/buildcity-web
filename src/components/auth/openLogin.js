import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LOGIN_SHEET } from "../../config/features";

/**
 * openLogin({ redirect, state }): asks the visitor to log in without leaving the page. Afterwards they go to `redirect`
 * (with `state`, for example a Buy Now item), or stay where they are. The sheet is a step in the browser's history, so
 * Back closes it. With LOGIN_SHEET off, the /login page opens instead.
 */
export function useOpenLogin() {
  const navigate = useNavigate();
  const { pathname, search, hash, state: here } = useLocation();
  return useCallback(
    ({ redirect = null, state = null } = {}) => {
      if (LOGIN_SHEET) {
        navigate({ pathname, search, hash }, { state: { ...here, loginSheet: { redirect, state } } });
      } else {
        navigate(`/login?redirect=${encodeURIComponent(redirect || pathname + search)}`, { state });
      }
    },
    [navigate, pathname, search, hash, here]
  );
}
