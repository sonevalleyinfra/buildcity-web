import { useState } from "react";
import Button from "../Button";
import { PasswordField, TextButton } from "../ui/AuthForm";
import useCheckedForm from "../ui/useCheckedForm";
import { saveToServer } from "../../config/saveToServer";
import ConfirmedPhone from "./ConfirmedPhone";
import FormError from "./FormError";
import { newPasswordProblems } from "./partnerCheck";
import usePartnerOtp from "./usePartnerOtp";

/** A new password for a shop or a rep who forgot theirs. onDone(phone) once it is saved. */
export default function PartnerNewPassword({ phone, onDone, onBack }) {
  const otp = usePartnerOtp("forgot_password");
  const form = useCheckedForm({ phone, otp: "", password: "" }, (v) => newPasswordProblems(v, otp.isSentTo(v.phone)));
  const { field, formRef, refuse } = form;
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const good = form.check();
    if (!good || isBusy) return;
    setError("");
    setIsBusy(true);
    try {
      await saveToServer("POST", "/api/v1/auth/vendor/forgot-password", { phone: good.phone, otp: good.otp, newPassword: good.password.trim() });
      onDone(good.phone);
    } catch (err) {
      if (err.status === 401) refuse("otp", "This OTP didn't work. Check the SMS or send a new one.");
      else if (err.code === "WEAK_PASSWORD") refuse("password", err.message);
      else setError(err.message);
      setIsBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-4">
      {/* The server doesn't say whether a number has an account */}
      <ConfirmedPhone label="Registered mobile number" form={form} otp={otp} sentText="If this number has a partner account, the OTP is on its way." />
      <PasswordField label="New password" autoComplete="new-password" placeholder="At least 8 characters" {...field("password")} />
      <FormError>{error}</FormError>
      <Button type="submit" loading={isBusy}>{isBusy ? "Saving…" : "Set new password"}</Button>
      <div className="text-center">
        <TextButton onClick={onBack}>Back to sign in</TextButton>
      </div>
    </form>
  );
}
