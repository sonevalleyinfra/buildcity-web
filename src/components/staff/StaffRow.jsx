import { avatarTone, cx } from "../../pages/vendor/ui/format";
import { PhoneIcon } from "../../pages/vendor/ui/icons";
import { Button, Spinner } from "../../pages/vendor/ui/primitives";

const TONES = {
  good: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  waiting: "bg-amber-50 text-amber-800 ring-amber-600/20",
  off: "bg-rose-50 text-rose-700 ring-rose-600/20",
};
const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** A button of a row whose work takes a moment. tone "delete" and "quiet" stay in the background until they are looked for. */
export function RowButton({ tone = "plain", working, icon, children, className, ...props }) {
  const look = { plain: "secondary", good: "success", quiet: "ghost", delete: "ghost" }[tone];
  return (
    <Button variant={look} {...props} className={cx("min-h-11 whitespace-nowrap max-sm:px-3 lg:min-h-10", tone === "delete" && "text-rose-700 hover:bg-rose-50 hover:text-rose-800", className)}>
      {working ? <Spinner /> : icon}
      {children}
    </Button>
  );
}

/**
 * One entry of an admin's or a rep's list, such as a shop, a rep, a district or a coupon: what it is, how things stand and
 * how to call, with the buttons beside it (below on a phone). status: { label, tone } with a tone of TONES. icon: shown in
 * the place of the first letters of the name. note: a second line, such as an address. children: RowButtons.
 */
export default function StaffRow({ name, status, about, note, phone, icon, testId = "staff-row", children }) {
  return (
    <li data-testid={testId} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 px-4 py-4 sm:px-5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center lg:gap-4">
      <span aria-hidden="true" className={cx("flex h-12 w-12 items-center justify-center rounded-xl text-sm font-semibold", avatarTone(name))}>{icon || initials(name)}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <p className="min-w-0 break-words text-[15px] font-semibold leading-snug text-navy-950">{name}</p>
          <span className={cx("rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset", TONES[status.tone])}>{status.label}</span>
        </div>
        <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{about}</p>
        {note && <p className="mt-0.5 break-words text-[13px] leading-snug text-slate-600">{note}</p>}
        {phone && (
          <a href={`tel:+91${phone}`} className="-my-1 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold tabular-nums text-brand-700 hover:underline">
            <PhoneIcon className="h-4 w-4" />
            {phone}
          </a>
        )}
      </div>
      <div className="col-span-2 grid grid-cols-2 gap-2 has-[>:nth-child(3):last-child]:flex max-lg:*:grow lg:col-span-1 lg:flex">{children}</div>
    </li>
  );
}
