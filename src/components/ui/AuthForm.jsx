import { useId, useState } from "react";

// Shared pieces of the sign-in, create-account and partner forms, so every one of them lines up the same way.

export function AuthHeading({ title, children }) {
  return (
    <div className="mb-6">
      <h1 className="display text-[30px] text-navy-950">{title}</h1>
      <p className="mt-2 text-[15px] leading-snug text-slate-600">{children}</p>
    </div>
  );
}

const SHELL = "w-full rounded-xl border bg-white transition-[border-color,box-shadow]";
const CALM = "border-cement-200 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10";
const WRONG = "border-rose-500 focus-within:border-rose-600 focus-within:ring-4 focus-within:ring-rose-500/10";
const INPUT_TEXT = "text-base text-slate-900 placeholder:text-slate-500 outline-none";

/**
 * One labelled field. `prefix` puts a fixed label such as +91 inside the box, `inside` a button at its end; `action` sits beside it; `labelAction` beside the label.
 * `error` shows under the field and takes the place of the hint. `rows` makes it a box for several lines; `children` a select.
 */
export function AuthField({ id, label, hint, error, optional, prefix, inside, action, labelAction, className = "", inputRef, children, rows, ...input }) {
  const autoId = useId();
  const fieldId = id || autoId;
  const note = error || hint;
  const wired = { ref: inputRef, id: fieldId, ...(error ? { "aria-invalid": true } : {}), ...(note ? { "aria-describedby": `${fieldId}-note` } : {}), ...input };
  const box = `${SHELL} ${error ? WRONG : CALM}`;
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={fieldId} className="block text-sm font-medium text-slate-700">
          {label}
          {optional && <span className="font-normal text-slate-500"> (optional)</span>}
        </label>
        {labelAction}
      </div>
      <div className="flex gap-2">
        {children ? (
          <select className={`${box} ${INPUT_TEXT} select-arrow h-12 cursor-pointer truncate pl-3.5`} {...wired}>
            {children}
          </select>
        ) : rows ? (
          <textarea rows={rows} className={`${box} ${INPUT_TEXT} resize-none px-3.5 py-3 leading-snug ${className}`} {...wired} />
        ) : prefix || inside ? (
          <div className={`${box} flex h-12 min-w-0 items-center gap-2.5 px-3.5`}>
            {prefix && (
              <>
                <span className="shrink-0 text-base text-slate-600">{prefix}</span>
                <span className="h-5 w-px shrink-0 bg-cement-200" aria-hidden="true" />
              </>
            )}
            <input className={`h-full w-full min-w-0 bg-transparent ${INPUT_TEXT}`} {...wired} />
            {inside}
          </div>
        ) : (
          <input className={`${box} ${INPUT_TEXT} h-12 min-w-0 px-3.5 read-only:border-transparent read-only:bg-cement-100 read-only:text-slate-700 ${className}`} {...wired} />
        )}
        {action}
      </div>
      {note && <p id={`${fieldId}-note`} role={error ? "alert" : undefined} className={`mt-1.5 text-[13px] leading-snug ${error ? "font-medium text-rose-700" : "text-slate-600"}`}>{note}</p>}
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

/** A password that can be shown, so nobody has to type it twice */
export function PasswordField(props) {
  const [isShown, setIsShown] = useState(false);
  return (
    <AuthField
      {...props}
      type={isShown ? "text" : "password"}
      autoCapitalize="none"
      spellCheck={false}
      inside={
        <button type="button" onClick={() => setIsShown((on) => !on)} aria-label={isShown ? "Hide password" : "Show password"} className="-mr-2 h-10 shrink-0 cursor-pointer rounded-lg px-2 text-sm font-semibold text-slate-600 transition-colors hover:text-navy-950">
          {isShown ? "Hide" : "Show"}
        </button>
      }
    />
  );
}

export function SendOtpButton({ cooldown, sent, ...props }) {
  return (
    <button
      type="button"
      className="h-12 shrink-0 cursor-pointer rounded-xl bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 disabled:cursor-not-allowed disabled:opacity-60"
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
