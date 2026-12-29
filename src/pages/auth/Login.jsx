import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../layouts/AuthLayout";
import CustomerAuth from "../../components/auth/CustomerAuth";
import { isVendorApp } from "../../config/appMode";
import usePageTitle from "../../utils/usePageTitle";
import PartnerLogin from "./PartnerLogin";

// Only an address on this website: "//example.com" and full links would lead somewhere else
const insidePath = (path) => (path && /^\/(?![/\\])/.test(path) ? path : "/");

/** /login and /register: number, OTP, then the details of a new customer. The login sheet shows the same steps over a page. */
export default function Login() {
  const navigate = useNavigate();
  const { state } = useLocation(); // carries a Buy Now item on to checkout
  const [params] = useSearchParams();
  usePageTitle(isVendorApp ? "" : "Log in"); // the partner page has a title of its own
  if (isVendorApp) return <PartnerLogin />;

  return (
    <AuthLayout>
      <CustomerAuth
        initialPhone={(params.get("phone") || "").replace(/\D/g, "").slice(-10)}
        onDone={() => navigate(insidePath(params.get("redirect")), { replace: true, state })}
      />
    </AuthLayout>
  );
}
