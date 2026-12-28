import CopyButton from "./CopyButton";
import { WhatsAppIcon } from "../ui/Icons";
import { shareUrl, whatsAppShare } from "../../config/site";
import { walletTerms } from "../../utils/walletTerms";

/** The customer's own code to give to friends, and what it brings. Away while referrals are switched off. */
export default function ReferFriend({ code, settings, className = "" }) {
  const { referral, referralLimits } = walletTerms(settings);
  if (!code || !referral) return null;
  const message = `BuildCity brings cement, TMT bars, sand, gitti and paint from local shops to your site. Sign up with my code ${code}: ${shareUrl("/")}`;
  return (
    <section aria-labelledby="refer-title" className={className}>
      <h2 id="refer-title" className="text-[17px] font-semibold text-navy-950">Tell a friend, earn on their orders</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600 tabular-nums">{referral}</p>
      <div className="mt-4 rounded-2xl bg-cement-100 p-4">
        <p className="text-[13px] text-slate-600">Your code</p>
        <p className="rate selectable-text mt-0.5 select-all text-[32px] tracking-[0.08em] text-navy-950">{code}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <CopyButton text={code} label="Copy your code" className="!h-12 !bg-white" />
          <a href={whatsAppShare(message)} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-navy-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98]">
            <WhatsAppIcon className="h-[18px] w-[18px]" /> Share
          </a>
        </div>
      </div>
      {referralLimits && <p className="mt-3 text-[13px] leading-relaxed text-slate-600 tabular-nums">{referralLimits}</p>}
    </section>
  );
}
