import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../../components/Navbar";
import CouponsSheet from "../../components/profile/CouponsSheet";
import EditProfileSheet from "../../components/profile/EditProfileSheet";
import PassbookSheet from "../../components/profile/PassbookSheet";
import ReferFriend from "../../components/profile/ReferFriend";
import { useHelp } from "../../components/help/useHelp";
import { CheckIcon, ChevronRightIcon, HeadsetIcon, InfoIcon, LogOutIcon, MapIcon, ReceiptIcon, TagIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import { API_BASE_URL } from "../../config/api";
import { authFetch } from "../../config/authFetch";
import { useStorefront } from "../../context/AdminContext";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrderContext";
import { isLiveCoupon } from "../../utils/couponCheck";
import { realName } from "../../utils/customerName";
import { countLabel, rupees } from "../../utils/priceDisplay";
import usePageTitle from "../../utils/usePageTitle";

// The last answer is shown at once while the page asks again
const savedWallet = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

function useWallet(user) {
  const key = `buildcity_wallet_${user?.id || "guest"}`;
  const [wallet, setWallet] = useState(() => savedWallet(key));
  const signedIn = Boolean(user);
  const refresh = useCallback(() => {
    if (!signedIn) return;
    authFetch(`${API_BASE_URL}/api/v1/wallet`)
      .then((r) => r.json())
      .then((data) => {
        if (!data?.success) return;
        setWallet(data);
        try {
          localStorage.setItem(key, JSON.stringify(data));
        } catch { /* a full or blocked storage only means that it is asked again next time */ }
      })
      .catch(() => {});
  }, [key, signedIn]);
  useEffect(refresh, [refresh]);
  return { wallet, refresh };
}

const ROW = "group flex min-h-16 w-full cursor-pointer items-center gap-4 py-2 text-left text-[15px] font-semibold text-navy-950";
function RowContent({ icon: Icon, label, note, arrow = true }) {
  return (
    <>
      <Icon className="h-[22px] w-[22px] shrink-0 text-slate-600" />
      <span className="flex-1">{label}</span>
      {note && <span className="text-sm font-normal text-slate-600 tabular-nums">{note}</span>}
      {arrow && <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 group-hover:translate-x-0.5" />}
    </>
  );
}

export default function Profile() {
  const { user, logout, updateProfile } = useAuth();
  const { ordersSummary } = useOrders();
  const { coupons = [] } = useStorefront();
  const openHelp = useHelp();
  const navigate = useNavigate();
  const { wallet, refresh } = useWallet(user);
  const [sheet, setSheet] = useState(""); // "passbook", "coupons" or "edit"
  const [saved, setSaved] = useState(false);
  usePageTitle("Profile");

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(timer);
  }, [saved]);

  const liveCoupons = coupons.filter((c) => isLiveCoupon(c));
  const orderCount = Number(ordersSummary?.totalOrders || 0);
  // Same balance as checkout. Never add up wallet.transactions: the server sends only the latest 50.
  const balance = Math.max(0, Number(wallet?.balance ?? user?.walletBalance ?? 0));
  const close = () => setSheet("");

  const save = async (typed) => {
    await updateProfile(typed);
    close();
    setSaved(true);
  };
  const signOut = () => {
    logout();
    navigate("/login");
  };

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white pb-28 lg:pb-16">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Profile" titleAs="p" />

      <main className="bc-fade-in mx-auto flex max-w-2xl flex-col gap-8 px-4 pt-6 sm:px-6 lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-x-16 lg:pt-12">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="display break-words text-[34px] text-navy-950 lg:text-[44px]">{realName(user?.name) || "Your account"}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-600 tabular-nums">
              {user?.phone && <span className="block">+91 {user.phone}</span>}
              {user?.email && <span className="block break-all">{user.email}</span>}
            </p>
          </div>
          <button type="button" onClick={() => setSheet("edit")} aria-label="Edit profile" className="h-11 shrink-0 cursor-pointer rounded-xl bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98]">Edit</button>
        </div>
        <div role="status" className={saved ? "-mt-3 lg:col-start-1" : "hidden"}>
          {saved && (
            <p className="bc-rise-in flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
              <CheckIcon className="h-4 w-4 shrink-0 text-emerald-700" strokeWidth={2.4} /> Profile saved
            </p>
          )}
        </div>

        <div className="contents lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:block">
          <button
            type="button"
            onClick={() => {
              refresh();
              setSheet("passbook");
            }}
            className="group block w-full cursor-pointer rounded-2xl bg-navy-950 p-5 text-left text-white transition-colors hover:bg-navy-900"
          >
            <span className="block text-sm text-slate-300">Wallet</span>
            {wallet || user?.walletBalance !== undefined ? (
              <span className="rate mt-1 block break-words text-[44px]">₹{rupees(balance)}</span>
            ) : (
              <span className="mt-2 block h-9 w-28 animate-pulse rounded-lg bg-white/15" aria-label="Loading" />
            )}
            <span className="mt-4 flex items-center justify-between border-t border-white/15 pt-3.5 text-sm font-semibold">
              Passbook <ChevronRightIcon className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </span>
          </button>
          <ReferFriend code={wallet?.referralCode || user?.referralCode} settings={wallet?.settings} className="order-1 lg:mt-10" />
        </div>

        <nav aria-label="Account">
          <ul className="divide-y divide-cement-200 border-t-2 border-navy-950">
            <li><Link to="/orders" className={ROW}><RowContent icon={ReceiptIcon} label="My orders" note={orderCount > 0 ? countLabel(orderCount, "order") : ""} /></Link></li>
            <li><Link to="/addresses" className={ROW}><RowContent icon={MapIcon} label="Saved addresses" /></Link></li>
            {liveCoupons.length > 0 && (
              <li><button type="button" onClick={() => setSheet("coupons")} className={ROW}><RowContent icon={TagIcon} label="Coupons" note={`${liveCoupons.length} to use`} /></button></li>
            )}
            <li><button type="button" onClick={openHelp} className={ROW}><RowContent icon={HeadsetIcon} label="Help" /></button></li>
            <li><Link to="/terms" className={ROW}><RowContent icon={InfoIcon} label="Terms and policies" /></Link></li>
            <li><button type="button" onClick={signOut} className={`${ROW} !text-rose-700`}><RowContent icon={LogOutIcon} label="Log out" arrow={false} /></button></li>
          </ul>
        </nav>
      </main>

      <PassbookSheet open={sheet === "passbook"} onClose={close} wallet={wallet} balance={balance} />
      <CouponsSheet open={sheet === "coupons"} onClose={close} coupons={liveCoupons} />
      <EditProfileSheet open={sheet === "edit"} onClose={close} user={user} onSave={save} />
    </div>
  );
}
