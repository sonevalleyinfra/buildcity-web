import { rupees } from "../../utils/priceDisplay";
import { walletTerms } from "../../utils/walletTerms";
import SlideSheet from "../ui/SlideSheet";
import PassbookRows from "./PassbookRows";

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
        <PassbookRows entries={entries} className="mt-6 border-t-2 border-navy-950" />
      )}
    </SlideSheet>
  );
}
