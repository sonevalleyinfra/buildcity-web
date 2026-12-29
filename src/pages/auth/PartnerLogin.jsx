import { useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../layouts/AuthLayout";
import Button from "../../components/Button";
import PartnerNewPassword from "../../components/auth/PartnerNewPassword";
import PartnerSignIn from "../../components/auth/PartnerSignIn";
import PartnerSignUp from "../../components/auth/PartnerSignUp";
import { AuthHeading } from "../../components/ui/AuthForm";
import DoneTick from "../../components/ui/DoneTick";
import { SUPPORT_PHONES } from "../../config/support";
import usePageTitle from "../../utils/usePageTitle";

const HEADINGS = {
  admin: { title: "Admin sign in", text: "Use your admin mobile number and password." },
  login: { title: "Partner sign in", text: "Use your registered mobile number and password." },
  register: { title: "Become a BuildCity partner", text: "Add your shop details to start selling on BuildCity." },
  forgot: { title: "Reset password", text: "Confirm your mobile number, then choose a new password." },
};

function RequestSent({ phone, onSignIn }) {
  return (
    <div className="py-6 text-center">
      <div role="status">
        <DoneTick />
        <h1 className="display mt-5 text-[30px] text-navy-950">Request sent</h1>
        <p className="mt-2 text-balance text-[15px] leading-relaxed text-slate-600">
          Our team checks every new shop. Once yours is approved, sign in with{" "}
          <span className="whitespace-nowrap font-medium text-navy-950">+91 {phone.slice(0, 5)} {phone.slice(5)}</span> and your password.
        </p>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-slate-600">
        Questions? Call{" "}
        {SUPPORT_PHONES.map(({ href, display }, i) => (
          <span key={href}>{i > 0 && " or "}<a href={href} className="inline-block whitespace-nowrap py-1 font-semibold text-brand-700 hover:text-brand-600">{display}</a></span>
        ))}
      </p>
      <Button variant="outline" className="mt-6" onClick={onSignIn}>Go to sign in</Button>
    </div>
  );
}

/**
 * Password sign-in for shops, reps and admins; for partners also signing up and a new password. Those two have their own
 * address (?view=register, ?view=forgot), so Back leads to the sign-in form. /admin/login shows it as the admin page (admin).
 */
export default function PartnerLogin({ admin = false }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const [phone, setPhone] = useState(""); // goes along from one form to the next
  const [message, setMessage] = useState(""); // said above the sign-in form
  const [sentRequest, setSentRequest] = useState(false);
  const [hasMoved, setHasMoved] = useState(false);

  const asked = params.get("view");
  const view = !admin && (asked === "register" || asked === "forgot") ? asked : "login";
  const heading = HEADINGS[admin ? "admin" : view];
  usePageTitle(heading.title);

  const open = (next) => (typed) => {
    setPhone(typed);
    setMessage("");
    setSentRequest(false);
    setHasMoved(true);
    setParams({ view: next }, { state: { fromSignIn: true } });
    window.scrollTo(0, 0);
  };
  // The sign-in form is one step back, unless this address was opened directly
  const toSignIn = () => {
    setHasMoved(true);
    if (state?.fromSignIn) navigate(-1);
    else setParams({}, { replace: true });
    window.scrollTo(0, 0);
  };

  return (
    <AuthLayout partner>
      {view === "register" && sentRequest ? (
        <RequestSent phone={phone} onSignIn={toSignIn} />
      ) : (
        <div key={view} className={view === "login" && hasMoved ? "step-back" : "step-next"}>
          <AuthHeading title={heading.title}>{heading.text}</AuthHeading>
          {view === "login" && message && (
            <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm leading-relaxed text-emerald-800">{message}</div>
          )}
          {view === "register" ? (
            <PartnerSignUp
              phone={phone}
              onBack={toSignIn}
              onDone={(number) => {
                setPhone(number);
                setSentRequest(true);
                window.scrollTo(0, 0);
              }}
            />
          ) : view === "forgot" ? (
            <PartnerNewPassword
              phone={phone}
              onBack={toSignIn}
              onDone={(number) => {
                setPhone(number);
                setMessage("Password changed. Sign in with your new password.");
                toSignIn();
              }}
            />
          ) : (
            <PartnerSignIn admin={admin} phone={phone} onForgot={admin ? undefined : open("forgot")} onSignUp={open("register")} />
          )}
        </div>
      )}
    </AuthLayout>
  );
}
