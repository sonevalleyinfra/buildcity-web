import { GiftIcon, MegaphoneIcon, PackageIcon, PinIcon, TagIcon, UserIcon } from "./ui/Icons";

const KINDS = {
  offer: { icon: GiftIcon, label: "Offer", look: "bg-brand-50 text-brand-700" },
  price: { icon: TagIcon, label: "Price change", look: "bg-brand-50 text-brand-700" },
  order: { icon: PackageIcon, label: "Your order", look: "bg-navy-950 text-white" },
  address: { icon: PinIcon, label: "Your address", look: "bg-cement-100 text-navy-950" },
  auth: { icon: UserIcon, label: "Your account", look: "bg-cement-100 text-navy-950" },
  info: { icon: MegaphoneIcon, label: "News", look: "bg-cement-100 text-navy-950" },
};

const MIN = 60000;
const DAY = 24 * 60 * MIN;

/** "just now", "5 minutes ago", "yesterday", "12 Dec" */
function whenText(timestamp, now = Date.now()) {
  const gap = now - Number(timestamp || now);
  if (gap < MIN) return "just now";
  if (gap < 60 * MIN) return gap < 2 * MIN ? "1 minute ago" : `${Math.floor(gap / MIN)} minutes ago`;
  if (gap < DAY) return gap < 120 * MIN ? "1 hour ago" : `${Math.floor(gap / (60 * MIN))} hours ago`;
  if (gap < 2 * DAY) return "yesterday";
  return new Date(Number(timestamp)).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
}

/** One notification as customers see it. notice: { type, title, message, timestamp }; isNew marks one that wasn't read yet. */
export default function NoticeRow({ notice, isNew }) {
  const { icon: Icon, label, look } = KINDS[notice.type] || KINDS.info;
  return (
    <span className="flex w-full items-start gap-3 text-left">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${look}`}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[15px] font-semibold leading-snug text-navy-950">
          {isNew && <span className="mr-1.5 inline-block h-2 w-2 -translate-y-px rounded-full bg-brand-600"><span className="sr-only">New: </span></span>}
          {notice.title}
        </span>
        <span className="mt-0.5 block break-words text-sm leading-snug text-slate-700">{notice.message}</span>
        <span className="mt-1 block text-[13px] text-slate-600">{label}, {whenText(notice.timestamp)}</span>
      </span>
    </span>
  );
}
