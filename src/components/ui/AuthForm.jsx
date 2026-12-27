import { useId } from "react";
import { Link } from "react-router-dom";

// Shared pieces of the sign-in, create-account and partner forms, so every one of them lines up the same way.

export function AuthTabs({ active, redirectTo, state }) {
  const redirect = encodeURIComponent(redirectTo);
  const tab = "flex h-10 flex-1 items-center justify-center rounded-lg text-sm transition-colors";
  const tabs = [
    { key: "login", label: "Log in", to: `/login?redirect=${redirect}` },
    { key: "register", label: "Create account", to: `/register?redirect=${redirect}` },
  ];
  return (
    <nav aria-label="Account" className="mb-6 flex items-center gap-1 rounded-xl bg-slate-100 p-1">
      {tabs.map((t) =>
        t.key === active ? (
          <span key={t.key} aria-current="page" className={`${tab} bg-white font-semibold text-navy-950 shadow-2xs`}>
            {t.label}
          </span>
        ) : (
          <Link key={t.key} to={t.to} state={state} className={`${tab} font-medium text-slate-500 hover:text-navy-950`}>
            {t.label}
          </Link>
        )
      )}
    </nav>
  );
}

export function AuthHeading({ title, children }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{children}</p>
    </div>
  );
}

const SHELL = "h-12 w-full rounded-xl border border-slate-200 bg-white transition-colors";
const INPUT_TEXT = "text-base text-slate-900 placeholder:text-slate-400 outline-none";

// `prefix` puts a fixed label such as +91 inside the box; `action` sits beside it; `labelAction` beside the label.
export function AuthField({ id, label, hint, optional, prefix, action, labelAction, className = "", children, ...input }) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={fieldId} className="block text-sm font-medium text-slate-700">
          {label}
          {optional && <span className="font-normal text-slate-400"> (optional)</span>}
        </label>
        {labelAction}
      </div>
      <div className="flex gap-2">
        {children ? (
          <select id={fieldId} className={`${SHELL} ${INPUT_TEXT} px-3 focus:border-brand-500`} {...input}>
            {children}
          </select>
        ) : prefix ? (
          <div className={`${SHELL} flex min-w-0 items-center gap-2.5 px-3.5 focus-within:border-brand-500`}>
            <span className="shrink-0 text-base text-slate-500">{prefix}</span>
            <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
            <input id={fieldId} className={`w-full min-w-0 bg-transparent ${INPUT_TEXT}`} {...input} />
          </div>
        ) : (
          <input id={fieldId} className={`${SHELL} ${INPUT_TEXT} min-w-0 px-3.5 focus:border-brand-500 ${className}`} {...input} />
        )}
        {action}
      </div>
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function OtpField(props) {
  return (
    <AuthField
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      className="text-center text-lg font-semibold tracking-[0.3em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal"
      {...props}
    />
  );
}

export function SendOtpButton({ cooldown, sent, ...props }) {
  return (
    <button
      type="button"
      className="h-12 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
      {...props}
    >
      {cooldown > 0 ? `${cooldown}s` : sent ? "Resend OTP" : "Send OTP"}
    </button>
  );
}

export function TextButton({ accent = false, ...props }) {
  return (
    <button
      type="button"
      className={`cursor-pointer rounded-md py-1 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${accent ? "text-brand-700 hover:text-brand-600" : "text-slate-600 hover:text-navy-950"}`}
      {...props}
    />
  );
}
