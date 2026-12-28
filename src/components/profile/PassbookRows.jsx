import { formatDateTimeIST } from "../../utils/formatId";
import { passbookText } from "../../utils/passbookText";
import { rupees } from "../../utils/priceDisplay";

/** Every amount that came into a wallet or went out of it, for its owner and for the admin */
export default function PassbookRows({ entries, className = "" }) {
  return (
    <ul className={`divide-y divide-cement-200 ${className}`}>
      {entries.map((entry) => {
        const { title, label } = passbookText(entry);
        const added = Number(entry.amount) > 0;
        return (
          <li key={entry.id} className="flex items-start justify-between gap-4 py-3 tabular-nums">
            <div className="min-w-0">
              <p className="break-words text-[15px] font-medium leading-snug text-navy-950">{title}</p>
              <p className="mt-0.5 text-[13px] text-slate-600">{[label !== title && label, entry.createdAt && formatDateTimeIST(entry.createdAt)].filter(Boolean).join(", ")}</p>
            </div>
            <p className={`shrink-0 text-[15px] font-semibold ${added ? "text-emerald-700" : "text-navy-950"}`}>
              <span className="sr-only">{added ? "Added" : "Used"} </span>
              <span aria-hidden="true">{added ? "+" : "−"}</span> ₹{rupees(Math.abs(Number(entry.amount)))}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
