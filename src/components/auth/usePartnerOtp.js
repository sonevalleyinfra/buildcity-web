import { useState } from "react";
import { saveToServer } from "../../config/saveToServer";
import { phoneProblem } from "../staff/staffCheck";
import useSecondsUntil, { RESEND_AFTER_MS } from "./useSecondsUntil";

/**
 * The OTP that proves a partner's number. type: "register" or "forgot_password". It belongs to the number it was sent to:
 * after a change of the number a new one can be asked for at once.
 */
export default function usePartnerOtp(type) {
  const [sent, setSent] = useState({ to: null, again: 0 });
  const [failed, setFailed] = useState({ to: null, text: "" });
  const [isSending, setIsSending] = useState(false);
  const left = useSecondsUntil(sent.again);
  const isSentTo = (phone) => sent.to === phone;
  const waitFor = (phone) => (isSentTo(phone) ? left : 0);

  /** true once the OTP is on its way */
  const send = async (phone) => {
    if (isSending || waitFor(phone) > 0) return false;
    const wrong = phoneProblem(phone);
    setFailed({ to: phone, text: wrong });
    if (wrong) return false;
    setIsSending(true);
    try {
      await saveToServer("POST", "/api/v1/auth/otp/request", { phone, type });
      setSent({ to: phone, again: Date.now() + RESEND_AFTER_MS });
      return true;
    } catch (err) {
      setFailed({ to: phone, text: err.message });
      return false;
    } finally {
      setIsSending(false);
    }
  };
  return { isSending, isSentTo, waitFor, send, problemOf: (phone) => (failed.to === phone ? failed.text : "") };
}
