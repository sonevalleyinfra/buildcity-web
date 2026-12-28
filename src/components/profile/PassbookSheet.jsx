import SlideSheet from "../ui/SlideSheet";
import { formatDateTimeIST } from "../../utils/formatId";
import { passbookText } from "../../utils/passbookText";
import { rupees } from "../../utils/priceDisplay";
import { walletTerms } from "../../utils/walletTerms";

/** What is in the wallet, how it is used, and every amount that came in or went out. `wallet` is null while it loads. */
export default function PassbookSheet({ open, onClose, wallet, balance }) {
  const { cashback, use } = walletTerms(wallet?.settings);
  const entries = wallet?.transactions;
  return (
    <SlideSheet open={open} onClose={onClose} labelledBy="passbook-title">
      <h2 id="passbook-title" className="display pr-12 text-[26px] text-navy-950">Wallet passbook</h2>
      <p className="rate mt-3 text-[40px] text-navy-950">₹{rupees(balance)}</p>
      {use && <p className="mt-1 text-sm leading-relaxed text-slate-600 tabular-nums">{use}</p>}
      {!entries ? (
        <div role="status" aria-label="Loading your passbook" className="mt-6 space-y-3">
          {[1, 2, 3].map((n) => <div key={n} className="bc-skeleton h-11 rounded-lg" />)}
        </div>
      ) : entries.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-cement-50 p-5">
          <p className="text-[15px] font-semibold text-navy-950">No transactions yet</p>
          {cashback && <p className="mt-1 text-sm leading-relaxed text-slate-600 tabular-nums">{cashback}</p>}
        </div>
      ) : (
        <ul className="mt-6 divide-y divide-cement-200 border-t-2 border-navy-950">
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
      )}
    </SlideSheet>
  );
}
