import { useState } from "react";
import FormError from "../auth/FormError";
import Button from "../Button";
import { AuthField } from "../ui/AuthForm";
import SlideSheet from "../ui/SlideSheet";
import useCheckedForm from "../ui/useCheckedForm";
import { nameError, realName } from "../../utils/customerName";

const emailError = (email) => (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "Check the email address, for example ramesh@gmail.com." : "");

const problemsOf = ({ name, email }) => ({ name: nameError(name), email: emailError(email.trim()) });

function EditForm({ user, onSave }) {
  const { field, check, formRef } = useCheckedForm({ name: realName(user?.name), email: user?.email || "" }, problemsOf);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const typed = !saving && check();
    if (!typed) return;
    setSaving(true);
    setError("");
    try {
      await onSave({ name: typed.name.trim().replace(/\s+/g, " "), email: typed.email.trim() });
    } catch (err) {
      setError(`Profile not saved. ${err.message || "Please try again."}`);
      setSaving(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="mt-5 space-y-5">
      <AuthField label="Full name" autoComplete="name" autoCapitalize="words" placeholder="e.g. Ramesh Kumar" maxLength={60} {...field("name")} />
      <AuthField label="Email" optional type="email" inputMode="email" autoComplete="email" placeholder="e.g. ramesh@gmail.com" maxLength={120} {...field("email")} />
      <FormError>{error}</FormError>
      <Button type="submit" loading={saving}>{saving ? "Saving…" : "Save changes"}</Button>
    </form>
  );
}

/** Name and email. `onSave` may throw an Error to show; the form stays open then. */
export default function EditProfileSheet({ open, onClose, user, onSave }) {
  return (
    <SlideSheet open={open} onClose={onClose} backdropCloses={false} labelledBy="edit-profile-title">
      <h2 id="edit-profile-title" className="display pr-12 text-[26px] text-navy-950">Edit profile</h2>
      <EditForm user={user} onSave={onSave} />
    </SlideSheet>
  );
}
