import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Button from "../Button";
import { AuthField, TextButton } from "../ui/AuthForm";
import { useAuth } from "../../context/AuthContext";
import { realName } from "../../utils/customerName";
import { PARTNER_LOGIN } from "../../utils/loginPath";
import DetailsForm from "./DetailsForm";
import FormError from "./FormError";
import OtpBoxes from "./OtpBoxes";

const RESEND_AFTER_MS = 90 * 1000;
const DONE_MS = 1000;

const spaced = (phone) => `${phone.slice(0, 5)} ${phone.slice(5)}`;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function StaffMessage() {
  if (Capacitor.isNativePlatform()) return "This number belongs to a partner account. Please use the BuildCity Partner app.";
  return (
    <>
      This number belongs to a partner account.{" "}
      <Link to={PARTNER_LOGIN} className="font-semibold underline underline-offset-2">Go to partner sign in</Link>
    </>
  );
}

function useSecondsUntil(time) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (time <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= time) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [time]);
  return Math.max(0, Math.ceil((time - now) / 1000));
}

function DoneTick() {
  return (
    <svg viewBox="0 0 56 56" className="mx-auto h-16 w-16" fill="none" aria-hidden="true">
      <circle cx="28" cy="28" r="28" className="done-disc fill-emerald-50" />
      <circle cx="28" cy="28" r="26" className="done-ring stroke-emerald-600" strokeWidth="2.5" pathLength="1" transform="rotate(-90 28 28)" />
      <path d="M18 28.5l7 7 13.5-14.5" className="done-check stroke-emerald-600" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
    </svg>
  );
}

/**
 * Customer sign-in, the same on the /login page and in the login sheet: number, OTP, and for a new customer the details
 * form. New and returning customers start the same way. onDone() runs at the end, also when the details are skipped.
 * onStep(step) tells the sheet where the customer is.
 */
export default function CustomerAuth({ onDone, onStep, initialPhone = "", headingId }) {
  const { requestCustomerOtp, verifyOtp } = useAuth();
  const [step, setStep] = useState("phone"); // phone → otp → details (new customers) → done
  const [back, setBack] = useState(false);
  const [phone, setPhone] = useState(initialPhone);
  const [otp, setOtp] = useState("");
  const [otpType, setOtpType] = useState("login");
  const [resendAt, setResendAt] = useState(0);
  const [greeting, setGreeting] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [otpInvalid, setOtpInvalid] = useState(false);
  const phoneRef = useRef(null);
  const otpRef = useRef(null);
  const wait = useSecondsUntil(resendAt);

  const latest = useRef({ onDone, onStep });
  useEffect(() => {
    latest.current = { onDone, onStep };
  });

  useEffect(() => {
    latest.current.onStep?.(step);
    // On a phone the keyboard would cut into the opening animation, so there the first field waits for a tap
    if (step === "phone" && window.matchMedia("(pointer: fine)").matches) phoneRef.current?.focus({ preventScroll: true });
    if (step === "otp") otpRef.current?.focus({ preventScroll: true });
    if (step !== "done") return;
    const timer = setTimeout(() => latest.current.onDone(), DONE_MS);
    return () => clearTimeout(timer);
  }, [step]);

  const go = (next, { backwards = false } = {}) => {
    setError(null);
    setOtpInvalid(false);
    setBack(backwards);
    setStep(next);
  };

  const sendOtp = async (e) => {
    e?.preventDefault?.();
    if (busy) return;
    if (!/^\d{10}$/.test(phone)) {
      setError("Please enter a valid 10-digit mobile number.");
      phoneRef.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      setOtpType(await requestCustomerOtp(phone, step === "otp" ? otpType : "login"));
      setOtp("");
      setResendAt(Date.now() + RESEND_AFTER_MS);
      if (step === "otp") otpRef.current?.focus();
      else go("otp");
    } catch (err) {
      const message = err?.message || "";
      setError(
        err?.isStaffBlocked ? <StaffMessage />
        : /failed to fetch|network/i.test(message) ? "We couldn't reach the server. Check your internet and try again."
        : message || "We couldn't send the OTP. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const verify = async (code) => {
    if (busy) return;
    if (code.length < 6) {
      setError("Please enter the 6-digit OTP.");
      otpRef.current?.focus();
      return;
    }
    setError(null);
    setOtpInvalid(false);
    setBusy(true);
    try {
      const user = await verifyOtp({ phone, otp: code });
      const name = realName(user.name);
      if (name) {
        setGreeting(`Welcome back, ${name.split(" ")[0]}`);
        go("done");
      } else {
        go("details");
      }
    } catch (err) {
      const message = err?.message || "";
      setError(
        err?.isStaffBlocked ? <StaffMessage />
        : /failed to fetch|network/i.test(message) ? "We couldn't reach the server. Check your internet and try again."
        : message || "This OTP didn't work. Please try again."
      );
      setOtp("");
      setOtpInvalid(true);
      otpRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const changeOtp = (code) => {
    setOtp(code);
    if (code) {
      setOtpInvalid(false);
      setError(null);
    }
    if (code.length === 6 && code !== otp) verify(code);
  };

  const headings = {
    phone: { title: "Log in or sign up", text: "We'll send an OTP to your mobile number." },
    otp: {
      title: "Enter the OTP",
      text: (
        <>
          Sent to <span className="font-medium text-slate-700 tabular-nums">+91 {spaced(phone)}</span>
        </>
      ),
    },
    details: { title: "Welcome to BuildCity", text: "So the shop knows who is ordering." },
  };
  const heading = headings[step];

  return (
    <div key={step} className={back ? "step-back" : "step-next"}>
      {heading && (
        <div className="mb-5 pr-12">
          <h1 id={headingId} className="text-[22px] font-semibold leading-tight tracking-tight text-navy-950">{heading.title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{heading.text}</p>
        </div>
      )}

      {step === "phone" && (
        <form onSubmit={sendOtp} noValidate className="space-y-4">
          <AuthField
            inputRef={phoneRef}
            label="Mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={phone}
            onChange={(e) => {
              setPhone(tenDigits(e.target.value));
              setError(null);
            }}
            placeholder="Enter 10-digit mobile number"
          />
          <FormError>{error}</FormError>
          <Button type="submit" loading={busy}>{busy ? "Sending OTP…" : "Continue with OTP"}</Button>
          {!Capacitor.isNativePlatform() && (
            <p className="pt-1 text-center text-sm text-slate-500">
              Selling on BuildCity?{" "}
              <Link to={PARTNER_LOGIN} className="font-semibold text-brand-700 hover:text-brand-600">Partner sign in</Link>
            </p>
          )}
        </form>
      )}

      {step === "otp" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            verify(otp);
          }}
          noValidate
          className="space-y-4"
        >
          <OtpBoxes inputRef={otpRef} value={otp} onChange={changeOtp} invalid={otpInvalid} disabled={busy} aria-label="6-digit OTP" placeholder="Enter 6-digit OTP" />
          <FormError>{error}</FormError>
          <Button type="submit" loading={busy}>{busy ? "Please wait…" : "Verify & continue"}</Button>
          <div className="flex min-h-7 items-center justify-between gap-3">
            <TextButton
              disabled={busy}
              onClick={() => {
                setOtp("");
                go("phone", { backwards: true });
              }}
            >
              Change number
            </TextButton>
            {wait > 0 ? (
              <span className="py-1 text-sm text-slate-500 tabular-nums">Resend OTP in {clock(wait)}</span>
            ) : (
              <TextButton accent disabled={busy} onClick={sendOtp}>Resend OTP</TextButton>
            )}
          </div>
        </form>
      )}

      {step === "details" && (
        <DetailsForm
          submitLabel="Save and continue"
          onSaved={(name) => {
            setGreeting(`You're all set, ${name.split(" ")[0]}`);
            go("done");
          }}
          onSkip={onDone}
        />
      )}

      {step === "done" && (
        <div role="status" className="py-6 text-center">
          <DoneTick />
          <h1 id={headingId} className="mt-5 text-xl font-semibold tracking-tight text-navy-950">{greeting}</h1>
          <p className="mt-1 text-sm text-slate-500">You're logged in.</p>
        </div>
      )}
    </div>
  );
}

// "+91 98765 43210" and "098765 43210", as a phone's autofill writes them, are the same number
function tenDigits(text) {
  const digits = text.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits.slice(0, 10);
}
