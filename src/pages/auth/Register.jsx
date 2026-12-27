import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../layouts/AuthLayout";
import Button from "../../components/Button";
import { AuthField, AuthHeading, AuthTabs, OtpField, TextButton } from "../../components/ui/AuthForm";
import { useAuth } from "../../context/AuthContext";
import { saveToServer } from "../../config/saveToServer";

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation(); // its state carries a Buy Now item on to checkout
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/";
  const initialPhone = searchParams.get("phone") || "";

  const { requestOtp, verifyOtp } = useAuth();

  const [step, setStep] = useState("form"); // "form" | "otp"
  const [name, setName] = useState("");
  const [phone, setPhone] = useState(initialPhone);
  const [referralCode, setReferralCode] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(() => {
    try {
      const savedExpire = sessionStorage.getItem("buildcity_reg_otp_expire");
      if (savedExpire) {
        const remaining = Math.max(0, Math.ceil((Number(savedExpire) - Date.now()) / 1000));
        return remaining;
      }
    } catch {}
    return 0;
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          try { sessionStorage.removeItem("buildcity_reg_otp_expire"); } catch {}
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const formatCooldown = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return m > 0 ? `${m}:${s.toString().padStart(2, "0")}` : `${s}s`;
  };

  const handleSendOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (cooldown > 0 && step === "otp") return;
    setError("");

    if (!name.trim() || name.trim().length < 2) {
      setError("Please enter your full name (minimum 2 characters)");
      return;
    }

    if (!/^[\p{L}\p{M}\s.'-]+$/u.test(name.trim())) {
      setError("Please enter a valid name (letters, spaces, dots, hyphens and apostrophes)");
      return;
    }

    const cleanedMobile = phone.replace(/\D/g, "").slice(-10);
    if (cleanedMobile.length !== 10) {
      setError("Please enter a valid 10-digit mobile number");
      return;
    }

    setLoading(true);
    try {
      // A code can't be added later, so a mistyped one is caught here
      if (referralCode) {
        await saveToServer("POST", "/api/v1/wallet/validate-code", { code: referralCode }).catch((err) => {
          throw err.status === 404 ? new Error("This referral code was not found. Correct it, or leave the box empty.") : err;
        });
      }
      await requestOtp(cleanedMobile, "register");
      setStep("otp");
      const expireTime = Date.now() + 90 * 1000;
      try { sessionStorage.setItem("buildcity_reg_otp_expire", expireTime.toString()); } catch {}
      setCooldown(90);
    } catch (err) {
      if (err.alreadyRegistered) {
        setError(
          <span>
            {err.message || "This mobile number is already registered."}{" "}
            <Link to={`/login?redirect=${encodeURIComponent(redirectTo)}`} state={location.state} className="font-semibold underline underline-offset-2">
              Log in
            </Link>
          </span>
        );
      } else {
        const rawErr = err?.message || "";
        const cleanMsg = rawErr.toLowerCase().includes("failed to fetch")
          ? "Network connection issue. Please check your internet connection or try again."
          : rawErr || "Failed to send OTP. Please check mobile number.";
        setError(cleanMsg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    setError("");

    if (!/^\d{4,6}$/.test(otp.trim())) {
      setError("Please enter the 6-digit OTP sent to your mobile number");
      return;
    }

    setLoading(true);
    try {
      const cleanedMobile = phone.replace(/\D/g, "").slice(-10);
      await verifyOtp({
        phone: cleanedMobile,
        otp: otp.trim(),
        name: name.trim(),
        referralCode: referralCode ? referralCode.trim().toUpperCase() : undefined,
        role: "customer",
      });

      // Clear cooldown storage upon successful registration
      try { sessionStorage.removeItem("buildcity_reg_otp_expire"); } catch {}

      // Navigate to destination (e.g. /checkout if coming from cart) or home
      navigate(redirectTo, { replace: true, state: location.state });
    } catch (err) {
      setError(err?.message || "Verification failed. Please check OTP and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <AuthTabs active="register" redirectTo={redirectTo} state={location.state} />

      <AuthHeading title="Create your account">
        {step === "form" ? "Order building material from shops in your district." : `Enter the OTP sent to +91 ${phone.replace(/\D/g, "").slice(-10)}.`}
      </AuthHeading>

      {error && (
        <div role="alert" className="bc-fade-in mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm leading-relaxed text-rose-700">
          {error}
        </div>
      )}

      {step === "form" ? (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <AuthField
            label="Full name"
            type="text"
            autoComplete="name"
            required
            placeholder="e.g. Ramesh Kumar"
            value={name}
            onChange={(e) => setName(e.target.value.replace(/[^\p{L}\p{M}\s.'-]/gu, ""))}
          />
          <AuthField
            label="Mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            required
            maxLength={10}
            placeholder="10-digit mobile number"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
          />
          <AuthField
            label="Referral code"
            optional
            type="text"
            className="uppercase placeholder:normal-case"
            placeholder="e.g. BC7842"
            maxLength={10}
            value={referralCode}
            onChange={(e) => setReferralCode(e.target.value.toUpperCase().trim())}
            hint="Have an invite code from a contractor or friend? Add it to get your wallet reward."
          />
          <Button type="submit" loading={loading} disabled={!name.trim() || phone.replace(/\D/g, "").length !== 10}>
            {loading ? "Sending OTP…" : "Send Verification OTP"}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleVerifyAndRegister} className="space-y-4">
          <OtpField
            label="6-digit OTP"
            required
            placeholder="Enter 6-digit SMS OTP"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <Button type="submit" loading={loading} disabled={otp.length < 4}>
            {loading ? "Creating account…" : "Verify OTP & Create Account"}
          </Button>

          <div className="flex items-center justify-between gap-3">
            <TextButton onClick={() => { setStep("form"); setError(""); }}>Change details</TextButton>
            {cooldown > 0 ? (
              <span className="py-1 text-sm text-slate-500 tabular-nums">Resend OTP in {formatCooldown(cooldown)}</span>
            ) : (
              <TextButton accent onClick={handleSendOtp} disabled={loading}>
                Resend OTP
              </TextButton>
            )}
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
