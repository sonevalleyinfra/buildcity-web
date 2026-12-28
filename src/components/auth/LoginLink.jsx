import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useOpenLogin } from "./openLogin";

const plainClick = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/** "Log in" as a link: a tap opens the login sheet, "open in new tab" opens the /login page */
export function LoginLink(props) {
  const openLogin = useOpenLogin();
  return (
    <Link
      to="/login"
      onClick={(e) => {
        if (!plainClick(e)) return;
        e.preventDefault();
        openLogin();
      }}
      {...props}
    />
  );
}

/** For links to pages that need a login (Orders, Profile): a visitor who isn't logged in gets the sheet first */
export function useLoginFirst() {
  const { user } = useAuth();
  const openLogin = useOpenLogin();
  return (path) => (e) => {
    if (user || !plainClick(e)) return;
    e.preventDefault();
    openLogin({ redirect: path });
  };
}
