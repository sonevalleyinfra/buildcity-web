import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../layouts/AuthLayout";
import Button from "../../components/Button";
import { AuthField, AuthHeading, AuthTabs, OtpField, SendOtpButton, TextButton } from "../../components/ui/AuthForm";
import { useAuth } from "../../context/AuthContext";

import { Capacitor } from "@capacitor/core";
import { initVendorPushNotifications, getDeviceFcmToken, markFcmTokenSynced } from "../../utils/pushNotifications";
import { isVendorApp } from "../../config/appMode";
import { saveToServer } from "../../config/saveToServer";

const postPartner = async (path, body) => {
  const data = await saveToServer("POST", path, body);
  if (!data?.success) throw new Error(data?.error || "Something went wrong. Please try again.");
};

// Login screen component - customer, vendor aur admin sabhi yahan se login karte hain
// forceVendorMode se web route par direct password login khulta hai
export default function Login({ forceVendorMode = false }) {
  const navigate = useNavigate();
  const location = useLocation(); // its state carries a Buy Now item on to checkout
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/";

  const { requestOtp, verifyOtp, vendorLogin } = useAuth();

  // Mode do tarah ka hai: customer ke liye OTP aur partner/vendor ke liye password
  const isNativeCustomer = Capacitor.isNativePlatform() && !isVendorApp;
  const [mode, setMode] = useState(!isNativeCustomer && (isVendorApp || forceVendorMode) ? "vendor" : "standard");
  const [partnerSubView, setPartnerSubView] = useState("login"); // "login" | "register" | "forgot"
  const [step, setStep] = useState("phone"); // "phone" ya "otp" step
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [role] = useState("customer");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [otpError, setOtpError] = useState(""); // shown under "Send OTP"; error is shown above the submit button
  const [successMsg, setSuccessMsg] = useState("");

  // Partner Registration Form State
  const [regForm, setRegForm] = useState({
    shopName: "",
    ownerName: "",
    phone: "",
    district: "Varanasi",
    address: "",
    password: "",
    confirmPassword: "",
    otp: "",
  });
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [regCooldown, setRegCooldown] = useState(0);

  // Forgot Password State
  const [forgotForm, setForgotForm] = useState({
    phone: "",
    otp: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotCooldown, setForgotCooldown] = useState(0);

  const [cooldown, setCooldown] = useState(() => {
    try {
      const savedExpire = sessionStorage.getItem("buildcity_otp_expire");
      if (savedExpire) {
        const remaining = Math.max(0, Math.ceil((Number(savedExpire) - Date.now()) / 1000));
        return remaining;
      }
    } catch {}
    return 0;
  });

  useEffect(() => {
    if (regCooldown <= 0) return;
    const t = setInterval(() => setRegCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [regCooldown]);

  useEffect(() => {
    if (forgotCooldown <= 0) return;
    const t = setInterval(() => setForgotCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [forgotCooldown]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          try { sessionStorage.removeItem("buildcity_otp_expire"); } catch {}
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

  // Customer ke phone pe OTP bhejne ka function
  const handleSendOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (cooldown > 0 && step === "otp") return;
    setError("");
    const cleanedMobile = phone.replace(/\D/g, "").slice(-10);
    if (cleanedMobile.length !== 10) {
      setError("Please enter a valid 10-digit mobile number");
      return;
    }

    // Pehle check kar rahe hain ki yeh number partner ya staff ka toh nahi hai
    let isPartnerPhone = false;
    if (cleanedMobile === "9999999999" || cleanedMobile === "7777777777") {
      isPartnerPhone = true;
    } else {
      try {
        const savedVendors = localStorage.getItem("buildcity_admin_vendors");
        const vendors = savedVendors ? JSON.parse(savedVendors) : [];
        if (vendors.some((v) => (v.phone || "").replace(/\D/g, "").slice(-10) === cleanedMobile)) {
          isPartnerPhone = true;
        }
        const savedDrs = localStorage.getItem("buildcity_admin_drs");
        const drs = savedDrs ? JSON.parse(savedDrs) : [];
        if (drs.some((d) => (d.phone || "").replace(/\D/g, "").slice(-10) === cleanedMobile)) {
          isPartnerPhone = true;
        }
      } catch {}
    }

    if (isPartnerPhone) {
      if (isVendorApp) {
        setMode("vendor");
        setError("Please enter your password to login.");
      } else {
        setError(" This number is registered as a Partner account. Please use the BuildCity Partner app.");
      }
      return;
    }

    setLoading(true);
    try {
      await requestOtp(cleanedMobile, "login");
      setStep("otp");
      const expireTime = Date.now() + 90 * 1000;
      try { sessionStorage.setItem("buildcity_otp_expire", expireTime.toString()); } catch {}
      setCooldown(90);
    } catch (err) {
      if (err.notRegistered) {
        setError(
          <span>
            {err.message || "This mobile number is not registered."}{" "}
            <Link
              to={`/register?phone=${cleanedMobile}&redirect=${encodeURIComponent(redirectTo)}`}
              state={location.state}
              className="mt-1.5 block font-semibold underline underline-offset-2"
            >
              Create an account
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

  // Customer ka OTP verify karne ka function
  const handleVerify = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\d{4,6}$/.test(otp.trim())) {
      setError("Please enter the OTP sent to your mobile number");
      return;
    }

    setLoading(true);
    try {
      const cleanedMobile = phone.replace(/\D/g, "").slice(-10);
      const user = await verifyOtp({ phone: cleanedMobile, otp: otp.trim(), role });
      
      const home =
        user.role === "admin"
          ? "/admin/dashboard"
          : user.role === "dr"
          ? "/dr/dashboard"
          : user.role === "vendor"
          ? "/vendor/dashboard"
          : redirectTo;
          
      navigate(home, { replace: true, state: location.state });
    } catch (err) {
      setError(err?.message || "Verification failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Vendor aur partner ka password check karke login karne ka logic
  const handleVendorPasswordLogin = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\d{10}$/.test(phone.trim())) {
      setError("Please enter a valid 10-digit registered mobile number");
      return;
    }
    if (!password.trim()) {
      setError("Please enter your Login Password");
      return;
    }

    setLoading(true);
    try {
      // Device ka notification token nikaal rahe hain taaki login ke sath bhej sakein
      let fcmToken = null;
      try {
        fcmToken = localStorage.getItem("buildcity_permanent_device_token") || localStorage.getItem("vendor_fcm_token");
        if (!fcmToken && Capacitor.isNativePlatform()) {
          fcmToken = await getDeviceFcmToken(1500);
        }
      } catch {}

      const userObj = await vendorLogin({
        phone: phone.trim(),
        password: password.trim(),
        fcmToken,
      });

      const vid = userObj?.vendorInfo?.id || userObj?.vendorId || userObj?.id;
      // Vendor ke liye device token sync ho chuka hai
      if (vid && fcmToken && userObj.role === "vendor") markFcmTokenSynced(vid, fcmToken);
      if (vid) {
        initVendorPushNotifications(vid, { phone: phone.trim() }).catch(() => {});
      }
      const home =
        userObj.role === "admin"
          ? "/admin/dashboard"
          : userObj.role === "dr"
          ? "/dr/dashboard"
          : "/vendor/dashboard";

      navigate(home, { replace: true });
    } catch (err) {
      setError(err?.message || "Login failed. Invalid Mobile or Password.");
    } finally {
      setLoading(false);
    }
  };

  // 1. Partner Self-Registration Handlers
  const handleRegisterPartnerSendOtp = async () => {
    if (loading || regCooldown > 0) return;
    setError("");
    setOtpError("");
    setSuccessMsg("");
    const cleaned = regForm.phone.replace(/\D/g, "").slice(-10);
    if (cleaned.length !== 10) {
      setOtpError("Please enter a valid 10-digit mobile number.");
      return;
    }
    setLoading(true);
    try {
      await postPartner("/api/v1/auth/otp/request", { phone: cleaned, type: "register" });
      setRegOtpSent(true);
      setRegCooldown(90);
      setSuccessMsg(`OTP sent to +91 ${cleaned}. Please enter it below.`);
    } catch (err) {
      setOtpError(err?.message || "Could not send OTP. Please check the number.");
    } finally {
      setLoading(false);
    }
  };

  const handlePartnerRegisterSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setOtpError("");
    setSuccessMsg("");

    if (!regForm.shopName.trim()) {
      setError("Please enter your Shop / Business Name.");
      return;
    }
    if (!regForm.ownerName.trim()) {
      setError("Please enter Owner Name.");
      return;
    }
    const cleaned = regForm.phone.replace(/\D/g, "").slice(-10);
    if (cleaned.length !== 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!regForm.otp || regForm.otp.trim().length < 4) {
      setError("Please verify your phone by entering the OTP sent to your number.");
      return;
    }
    if (!regForm.password || regForm.password.trim().length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    const cleanRegPw = regForm.password.trim();
    const commonPasswords = ["12345678", "password", "password123", "vendor123", "admin123", "123456789", "buildcity123", "iloveyou"];
    if (commonPasswords.includes(cleanRegPw.toLowerCase())) {
      setError("This password is too common. Please choose a stronger password (e.g. MyShop@2026).");
      return;
    }
    if (cleaned && (cleanRegPw.includes(cleaned) || cleanRegPw.replace(/\D/g, "") === cleaned)) {
      setError("Password must not contain your mobile number.");
      return;
    }
    if (regForm.password !== regForm.confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setLoading(true);
    try {
      await postPartner("/api/v1/auth/vendor/register", {
        shopName: regForm.shopName.trim(),
        ownerName: regForm.ownerName.trim(),
        phone: cleaned,
        password: regForm.password.trim(),
        districtName: regForm.district,
        address: regForm.address.trim(),
        otp: regForm.otp.trim(),
      });
      setPartnerSubView("login");
      setSuccessMsg("Request submitted. The BuildCity team will review your shop and activate your account shortly.");
      setPhone(cleaned);
      setPassword("");
    } catch (err) {
      setError(err?.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // 2. Forgot Password Handlers
  const handleForgotSendOtp = async () => {
    if (loading || forgotCooldown > 0) return;
    setError("");
    setOtpError("");
    setSuccessMsg("");
    const cleaned = forgotForm.phone.replace(/\D/g, "").slice(-10);
    if (cleaned.length !== 10) {
      setOtpError("Please enter your 10-digit registered mobile number.");
      return;
    }
    setLoading(true);
    try {
      await postPartner("/api/v1/auth/otp/request", { phone: cleaned, type: "forgot_password" });
      setForgotOtpSent(true);
      setForgotCooldown(90);
      setSuccessMsg(`If +91 ${cleaned} has an active partner account, the OTP is on its way.`);
    } catch (err) {
      setOtpError(err?.message || "Could not send OTP. Check mobile number.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setOtpError("");
    setSuccessMsg("");
    const cleaned = forgotForm.phone.replace(/\D/g, "").slice(-10);
    if (cleaned.length !== 10) {
      setError("Enter registered 10-digit mobile number.");
      return;
    }
    if (!forgotForm.otp || forgotForm.otp.trim().length < 4) {
      setError("Please enter the verification OTP.");
      return;
    }
    if (!forgotForm.newPassword || forgotForm.newPassword.trim().length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    const cleanForgotPw = forgotForm.newPassword.trim();
    const commonPasswords = ["12345678", "password", "password123", "vendor123", "admin123", "123456789", "buildcity123", "iloveyou"];
    if (commonPasswords.includes(cleanForgotPw.toLowerCase())) {
      setError("This password is too common. Please choose a stronger password (e.g. MyShop@2026).");
      return;
    }
    if (cleaned && (cleanForgotPw.includes(cleaned) || cleanForgotPw.replace(/\D/g, "") === cleaned)) {
      setError("Password must not contain your mobile number.");
      return;
    }
    if (forgotForm.newPassword !== forgotForm.confirmPassword) {
      setError("New password and confirm password do not match.");
      return;
    }

    setLoading(true);
    try {
      await postPartner("/api/v1/auth/vendor/forgot-password", {
        phone: cleaned,
        otp: forgotForm.otp.trim(),
        newPassword: forgotForm.newPassword.trim(),
      });
      setPartnerSubView("login");
      setSuccessMsg("Password updated. You can now sign in with your new password.");
      setPhone(cleaned);
      setPassword("");
    } catch (err) {
      setError(err?.message || "Password reset failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const errorBox = (text) => text && (
    <div role="alert" className={`bc-fade-in mb-5 p-3.5 rounded-xl border text-sm leading-relaxed ${
      typeof text === "string" && (text.includes("Partner") || text.includes("Vendor") || text.includes("DR") || text.includes("Admin"))
        ? "bg-amber-50 border-amber-200 text-amber-900"
        : "bg-rose-50 border-rose-200 text-rose-700"
    }`}>
      {text}
    </div>
  );

  const isStandard = mode !== "vendor";
  const openPartnerView = (view) => {
    setError("");
    setOtpError("");
    setSuccessMsg("");
    setPartnerSubView(view);
  };
  const setReg = (field) => (e) => setRegForm({ ...regForm, [field]: e.target.value });
  const setForgot = (field) => (e) => setForgotForm({ ...forgotForm, [field]: e.target.value });
  const digits = (setter) => (e) => setter({ target: { value: e.target.value.replace(/\D/g, "") } });

  const heading = isStandard
    ? { title: "Welcome back", text: step === "phone" ? "Log in with an OTP sent to your registered mobile number." : `Enter the OTP sent to +91 ${phone}.` }
    : partnerSubView === "register"
    ? { title: "Become a BuildCity partner", text: "Add your shop details to start selling on BuildCity." }
    : partnerSubView === "forgot"
    ? { title: "Reset password", text: "Verify your mobile number to set a new password." }
    : { title: "Partner sign in", text: "Use your registered mobile number and password." };

  return (
    <AuthLayout>
      {!isVendorApp && isStandard && <AuthTabs active="login" redirectTo={redirectTo} state={location.state} />}

      <AuthHeading title={heading.title}>{heading.text}</AuthHeading>

      {successMsg && (
        <div role="status" className="bc-fade-in mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      {(isStandard || partnerSubView === "login") && errorBox(error)}

      {!isStandard && partnerSubView === "register" ? (
        <form onSubmit={handlePartnerRegisterSubmit} noValidate className="space-y-4">
          <AuthField label="Shop name" required value={regForm.shopName} onChange={setReg("shopName")} placeholder="e.g. Shree Ram Hardware & Building Materials" />
          <AuthField label="Owner name" required value={regForm.ownerName} onChange={setReg("ownerName")} placeholder="e.g. Ramesh Kumar" />
          <AuthField
            label="Mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={regForm.phone}
            onChange={digits(setReg("phone"))}
            placeholder="10-digit number"
            action={<SendOtpButton cooldown={regCooldown} sent={regOtpSent} disabled={loading || regCooldown > 0} onClick={handleRegisterPartnerSendOtp} />}
          />

          {errorBox(otpError)}

          {regOtpSent && <OtpField label="6-digit OTP" value={regForm.otp} onChange={digits(setReg("otp"))} placeholder="Enter SMS OTP" />}

          <AuthField label="District" value={regForm.district} onChange={setReg("district")}>
            <option value="Varanasi">Varanasi</option>
            <option value="Prayagraj">Prayagraj</option>
            <option value="Mirzapur">Mirzapur</option>
            <option value="Jaunpur">Jaunpur</option>
          </AuthField>
          <AuthField label="Shop address" optional value={regForm.address} onChange={setReg("address")} placeholder="e.g. Near Shiv Mandir, Main Road" />

          <div className="grid gap-4 sm:grid-cols-2">
            <AuthField label="Password" type="password" autoComplete="new-password" required value={regForm.password} onChange={setReg("password")} placeholder="Min 8 characters" />
            <AuthField label="Confirm password" type="password" autoComplete="new-password" required value={regForm.confirmPassword} onChange={setReg("confirmPassword")} placeholder="Re-enter password" />
          </div>

          {errorBox(error)}

          <Button type="submit" loading={loading}>{loading ? "Submitting…" : "Register as Partner"}</Button>
          <div className="text-center">
            <TextButton onClick={() => openPartnerView("login")}>Already a partner? Sign in</TextButton>
          </div>
        </form>
      ) : !isStandard && partnerSubView === "forgot" ? (
        <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
          <AuthField
            label="Registered mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={forgotForm.phone}
            onChange={digits(setForgot("phone"))}
            placeholder="10-digit number"
            action={<SendOtpButton cooldown={forgotCooldown} sent={forgotOtpSent} disabled={loading || forgotCooldown > 0} onClick={handleForgotSendOtp} />}
          />

          {errorBox(otpError)}

          {forgotOtpSent && <OtpField label="6-digit OTP" value={forgotForm.otp} onChange={digits(setForgot("otp"))} placeholder="Enter SMS OTP" />}

          <div className="grid gap-4 sm:grid-cols-2">
            <AuthField label="New password" type="password" autoComplete="new-password" required value={forgotForm.newPassword} onChange={setForgot("newPassword")} placeholder="Min 8 characters" />
            <AuthField label="Confirm password" type="password" autoComplete="new-password" required value={forgotForm.confirmPassword} onChange={setForgot("confirmPassword")} placeholder="Re-enter password" />
          </div>

          {errorBox(error)}

          <Button type="submit" loading={loading} disabled={!forgotOtpSent}>{loading ? "Saving…" : "Set new password"}</Button>
          <div className="text-center">
            <TextButton onClick={() => openPartnerView("login")}>Back to sign in</TextButton>
          </div>
        </form>
      ) : !isStandard ? (
        <form onSubmit={handleVendorPasswordLogin} noValidate className="space-y-4">
          <AuthField
            id="partner-phone"
            label="Mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
            placeholder="10-digit number"
            autoFocus
          />
          <AuthField
            id="partner-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            labelAction={
              <TextButton
                accent
                onClick={() => {
                  setForgotForm({ phone: phone || "", otp: "", newPassword: "", confirmPassword: "" });
                  openPartnerView("forgot");
                }}
              >
                Forgot password?
              </TextButton>
            }
          />

          <Button type="submit" loading={loading}>{loading ? "Signing in" : "Sign in"}</Button>

          <div className="space-y-3 border-t border-slate-200 pt-5 text-center">
            <p className="text-sm text-slate-500">New dealer or material supplier?</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRegForm({
                  shopName: "",
                  ownerName: "",
                  phone: phone || "",
                  district: "Varanasi",
                  address: "",
                  password: "",
                  confirmPassword: "",
                  otp: "",
                });
                openPartnerView("register");
              }}
            >
              Become a partner
            </Button>
          </div>
        </form>
      ) : step === "phone" ? (
        <form onSubmit={handleSendOtp} noValidate className="space-y-4">
          <AuthField
            label="Mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
            placeholder="Enter 10-digit mobile number"
            autoFocus
          />
          <Button type="submit" loading={loading}>{loading ? "Sending OTP…" : "Continue with OTP"}</Button>

          {!Capacitor.isNativePlatform() && !isVendorApp && (
            <p className="border-t border-slate-200 pt-5 text-center text-sm text-slate-500">
              Selling on BuildCity?{" "}
              <Link to="/vendor/login" className="font-semibold text-brand-700 hover:text-brand-600">
                Partner sign in
              </Link>
            </p>
          )}
        </form>
      ) : (
        <form onSubmit={handleVerify} noValidate className="space-y-4">
          <OtpField
            label="6-digit OTP"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            placeholder="Enter 6-digit OTP"
            autoFocus
          />
          <Button type="submit" loading={loading}>{loading ? "Verifying…" : "Verify & Login"}</Button>

          <div className="flex items-center justify-between gap-3">
            <TextButton
              onClick={() => {
                setStep("phone");
                setOtp("");
                setError("");
              }}
            >
              Change number
            </TextButton>
            {cooldown > 0 ? (
              <span className="py-1 text-sm text-slate-500 tabular-nums">Resend OTP in {formatCooldown(cooldown)}</span>
            ) : (
              <TextButton accent disabled={loading} onClick={handleSendOtp}>
                Resend OTP
              </TextButton>
            )}
          </div>
        </form>
      )}

      <div id="recaptcha-container"></div>
    </AuthLayout>
  );
}