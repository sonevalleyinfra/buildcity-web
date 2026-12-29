import { useEffect, useRef } from "react";
import tenDigits from "../../utils/tenDigits";
import { AuthField, OtpField, SendOtpButton } from "../ui/AuthForm";

const sixDigits = (text) => text.replace(/\D/g, "").slice(0, 6);

/**
 * A partner's mobile number with "Send OTP" beside it, and the box for the OTP once it is on its way.
 * form: from useCheckedForm, with the checks of partnerCheck.js; otp: from usePartnerOtp; sentText: what to say then.
 */
export default function ConfirmedPhone({ label, form, otp, sentText }) {
  const { field, problems, set, values: { phone } } = form;
  const isSent = otp.isSentTo(phone);
  const wait = otp.waitFor(phone);
  const otpRef = useRef(null);
  useEffect(() => {
    if (isSent) otpRef.current?.focus();
  }, [isSent]);

  const send = async () => {
    if (!(await otp.send(phone))) return;
    set("otp", "");
    otpRef.current?.focus();
  };
  return (
    <>
      <AuthField
        label={label} prefix="+91" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" {...field("phone")}
        error={problems.phone || otp.problemOf(phone) || problems.sendOtp} onChange={(e) => set("phone", tenDigits(e.target.value))}
        action={<SendOtpButton name="sendOtp" cooldown={wait} sent={isSent} disabled={otp.isSending || wait > 0} onClick={send} />}
      />
      {isSent && (
        <div className="bc-rise-in">
          <OtpField label="6-digit OTP" placeholder="Enter SMS OTP" hint={sentText} inputRef={otpRef} {...field("otp")} onChange={(e) => set("otp", sixDigits(e.target.value))} />
        </div>
      )}
    </>
  );
}
