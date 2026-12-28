import { useEffect, useRef, useState } from "react";
import Button from "../Button";
import { AuthField, TextButton } from "../ui/AuthForm";
import { useAuth } from "../../context/AuthContext";
import { nameError, realName } from "../../utils/customerName";
import FormError from "./FormError";

/** What BuildCity needs to know about a new customer. onSaved(name) runs once the server has it; without onSkip it can't be left for later. */
export default function DetailsForm({ submitLabel, onSaved, onSkip }) {
  const { completeOnboarding } = useAuth();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState(null); // { text, field }
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);
  const codeRef = useRef(null);

  useEffect(() => {
    nameRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (showCode) codeRef.current?.focus({ preventScroll: true });
  }, [showCode]);

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const problem = nameError(name);
    if (problem) {
      setError({ text: problem, field: "name" });
      nameRef.current?.focus();
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const saved = await completeOnboarding({ name: realName(name), referralCode: code.trim() });
      onSaved(saved.name);
    } catch (err) {
      setError({ text: err.message, field: err.field });
      if (err.field === "referralCode") codeRef.current?.focus();
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <AuthField
        inputRef={nameRef}
        label="Full name"
        autoComplete="name"
        autoCapitalize="words"
        maxLength={60}
        placeholder="e.g. Ramesh Kumar"
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-invalid={error?.field === "name" || undefined}
      />
      {showCode ? (
        <div className="bc-rise-in">
          <AuthField
            inputRef={codeRef}
            label="Referral code"
            optional
            autoComplete="off"
            className="uppercase placeholder:normal-case"
            placeholder="e.g. BC7842"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().trim())}
            aria-invalid={error?.field === "referralCode" || undefined}
          />
        </div>
      ) : (
        <TextButton accent onClick={() => setShowCode(true)}>Have a referral code?</TextButton>
      )}

      <FormError>{error?.text}</FormError>

      <Button type="submit" loading={saving}>{saving ? "Saving…" : submitLabel}</Button>
      {onSkip && (
        <div className="text-center">
          <TextButton onClick={onSkip} disabled={saving}>Skip for now</TextButton>
        </div>
      )}
    </form>
  );
}
