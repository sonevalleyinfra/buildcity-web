import { useState } from "react";
import Button from "../Button";
import { AuthField, PasswordField, TextButton } from "../ui/AuthForm";
import useCheckedForm from "../ui/useCheckedForm";
import { saveToServer } from "../../config/saveToServer";
import { useRegion } from "../../context/RegionContext";
import { getDeviceFcmToken } from "../../utils/pushNotifications";
import ConfirmedPhone from "./ConfirmedPhone";
import FormError from "./FormError";
import { signUpProblems } from "./partnerCheck";
import usePartnerOtp from "./usePartnerOtp";

const DISTRICTS = ["Varanasi", "Prayagraj", "Mirzapur", "Jaunpur"];

/** A shop asks to sell on BuildCity. onDone(phone) once the server has the request; the admin switches the account on. */
export default function PartnerSignUp({ phone, onDone, onBack }) {
  const { regions } = useRegion(); // the districts that are open
  const otp = usePartnerOtp("register");
  const form = useCheckedForm({ shopName: "", ownerName: "", phone, otp: "", district: DISTRICTS[0], address: "", password: "" }, (v) => signUpProblems(v, otp.isSentTo(v.phone)));
  const { field, formRef, refuse, values } = form;
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const isOpen = regions.some((r) => r.name.toLowerCase() === values.district.toLowerCase());

  const submit = async (e) => {
    e.preventDefault();
    const good = form.check();
    if (!good || isBusy) return;
    setError("");
    setIsBusy(true);
    try {
      await saveToServer("POST", "/api/v1/auth/vendor/register", {
        shopName: good.shopName.trim(), ownerName: good.ownerName.trim(), phone: good.phone, otp: good.otp,
        districtName: good.district, address: good.address.trim(), password: good.password.trim(),
        fcmToken: await getDeviceFcmToken(1500), // in the app, this phone rings once the shop is approved
      });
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
      <AuthField label="Shop name" autoComplete="organization" autoCapitalize="words" maxLength={80} placeholder="e.g. Shree Ram Hardware" {...field("shopName")} />
      <AuthField label="Owner's name" autoComplete="name" autoCapitalize="words" maxLength={60} placeholder="e.g. Ramesh Kumar" {...field("ownerName")} />
      <ConfirmedPhone label="Mobile number" form={form} otp={otp} sentText="Sent by SMS. You'll sign in with this number." />
      <AuthField label="District" hint={isOpen ? undefined : `Not open in ${values.district} yet. You can still register.`} {...field("district")}>
        {DISTRICTS.map((name) => <option key={name}>{name}</option>)}
      </AuthField>
      <AuthField label="Shop address" optional autoComplete="street-address" maxLength={200} placeholder="e.g. Near Shiv Mandir, Main Road" {...field("address")} />
      <PasswordField label="Choose a password" autoComplete="new-password" placeholder="At least 8 characters" {...field("password")} />

      <FormError>{error}</FormError>
      <Button type="submit" loading={isBusy}>{isBusy ? "Sending…" : "Register as partner"}</Button>
      <div className="text-center">
        <TextButton onClick={onBack}>Already a partner? Sign in</TextButton>
      </div>
    </form>
  );
}
