import { useHelp } from "../help/useHelp";
import { HeadsetIcon } from "../ui/Icons";

/** The round help button of the landing page. It stays above the bottom menu, and above the cart bar while that shows. */
export default function HelpButton() {
  const openHelp = useHelp();
  return (
    <button
      type="button"
      onClick={openHelp}
      aria-label="Help: WhatsApp or call"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-30 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-navy-950 text-white shadow-[0_8px_24px_-6px_rgba(15,23,42,0.45)] ring-4 ring-white/70 transition-[transform,bottom,background-color] duration-200 in-[:has([data-cart-bar])]:bottom-[calc(8.75rem+env(safe-area-inset-bottom))] hover:bg-navy-900 active:scale-[0.96] sm:right-5 lg:bottom-6 lg:right-6 lg:in-[:has([data-cart-bar])]:bottom-6"
    >
      <HeadsetIcon className="h-[22px] w-[22px]" />
    </button>
  );
}
