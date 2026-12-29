import { WhatsAppIcon } from "./ui/Icons";
import { whatsAppLink } from "../config/support";
import { useRegion } from "../context/RegionContext";

/** For what isn't on the site: the visitor can ask for it instead of leaving. what: e.g. "Tiles", or what was searched. */
export default function AskForIt({ what, className = "" }) {
  const { region } = useRegion();
  const place = region?.name || "my district";
  const text = what ? `Hello BuildCity, I am looking for ${what} in ${place}.` : `Hello BuildCity, I am looking for something I can't find on the website. My district is ${place}.`;
  return (
    <a
      href={whatsAppLink(text)}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-cement-100 px-5 py-2.5 text-[15px] font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.98] ${className}`}
    >
      <WhatsAppIcon className="h-5 w-5 shrink-0 text-[#128C7E]" />
      {what ? "Ask us for it on WhatsApp" : "Can't find it? Ask us on WhatsApp"}
    </a>
  );
}
