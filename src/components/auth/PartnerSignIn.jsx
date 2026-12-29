import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Button from "../Button";
import { AuthField, PasswordField, TextButton } from "../ui/AuthForm";
import useCheckedForm from "../ui/useCheckedForm";
import { useAuth } from "../../context/AuthContext";
import { getDeviceFcmToken, initVendorPushNotifications, markFcmTokenSynced } from "../../utils/pushNotifications";
import { PARTNER_LOGIN } from "../../utils/loginPath";
import tenDigits from "../../utils/tenDigits";
import FormError from "./FormError";
import { signInProblems } from "./partnerCheck";

const DASHBOARDS = { admin: "/admin/dashboard", dr: "/dr/dashboard" };

// The phone's address for notifications, sent along so the shop hears of its next order at once
async function deviceToken() {
  try {
    const kept = localStorage.getItem("buildcity_permanent_device_token") || localStorage.getItem("vendor_fcm_token");
    return kept || (Capacitor.isNativePlatform() ? await getDeviceFcmToken(1500) : null);
  } catch {
    return null;
  }
}

/** Number and password. The admin's page has no sign-up and no "Forgot password?": neither works for an admin. */
export default function PartnerSignIn({ admin, phone, onForgot, onSignUp }) {
  const { vendorLogin } = useAuth();
  const navigate = useNavigate();
  const form = useCheckedForm({ phone, password: "" }, signInProblems);
  const { field, formRef, set, values } = form;
  const [error, setError] = useState(null); // { text, isNotice }
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    // On a phone the keyboard would cover half of the page before it has been read
    if (window.matchMedia("(pointer: fine)").matches) formRef.current?.elements[phone ? "password" : "phone"].focus({ preventScroll: true });
  }, [formRef, phone]);

  const submit = async (e) => {
    e.preventDefault();
    const good = form.check();
    if (!good || isBusy) return;
    setError(null);
    setIsBusy(true);
    try {
      const fcmToken = await deviceToken();
      const user = await vendorLogin({ phone: good.phone, password: good.password, fcmToken });
      const id = user.vendorInfo?.id || user.vendorId || user.id;
      if (id && fcmToken && user.role === "vendor") markFcmTokenSynced(id, fcmToken);
      if (id) initVendorPushNotifications(id, { phone: good.phone }).catch(() => {});
      navigate(DASHBOARDS[user.role] || "/vendor/dashboard", { replace: true });
    } catch (err) {
      setError({ text: err.message, isNotice: err.code === "PENDING_APPROVAL" });
      setIsBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-4">
      <AuthField
        label="Mobile number" prefix="+91" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number"
        {...field("phone")} onChange={(e) => set("phone", tenDigits(e.target.value))}
      />
      <PasswordField
        label="Password" autoComplete="current-password" placeholder="Enter password" {...field("password")}
        labelAction={onForgot && <TextButton accent onClick={() => onForgot(values.phone)}>Forgot password?</TextButton>}
      />
      <FormError tone={error?.isNotice ? "notice" : "error"}>{error?.text}</FormError>
      <Button type="submit" loading={isBusy}>{isBusy ? "Signing in…" : "Sign in"}</Button>

      {admin ? (
        <p className="border-t border-cement-200 pt-5 text-center text-sm text-slate-600">
          Shop or district rep?{" "}
          <Link to={PARTNER_LOGIN} className="font-semibold text-brand-700 hover:text-brand-600">Partner sign in</Link>
        </p>
      ) : (
        <div className="space-y-3 border-t border-cement-200 pt-5 text-center">
          <p className="text-sm text-slate-600">New dealer or material supplier?</p>
          <Button type="button" variant="outline" onClick={() => onSignUp(values.phone)}>Become a partner</Button>
        </div>
      )}
    </form>
  );
}
