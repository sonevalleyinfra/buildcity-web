import { useMemo } from "react";
import { Capacitor } from "@capacitor/core";
import CatalogRetry from "../../components/CatalogRetry";
import Footer from "../../components/Footer";
import Navbar from "../../components/Navbar";
import RateList from "../../components/rates/RateList";
import TodaysRates from "../../components/rates/TodaysRates";
import EmptyState from "../../components/ui/EmptyState";
import { StoreIcon, WhatsAppIcon } from "../../components/ui/Icons";
import MobileHeader from "../../components/ui/MobileHeader";
import RowLink from "../../components/ui/RowLink";
import { shareUrl, whatsAppShare } from "../../config/site";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { WorkIcon } from "../../data/works";
import { findMart } from "../../utils/martMinimum";
import { boardRate, indiaDate, ratesByMaterial } from "../../utils/rates";
import usePageTitle from "../../utils/usePageTitle";

// On a wide screen sand and gitti share a place, so the lists make two even columns
const PLACES = [["cement"], ["tmt"], ["sand", "gitti"], ["paint"]];

const rateInWords = ({ name, unitName, offers: [{ rate, min }] }) => `${name}: ${boardRate(rate)} per ${unitName}${min ? `, minimum ${min}` : ""}`;

/** "Aaj ka rate": what the main materials cost here today, the lowest of each on a board and every product below it */
export default function Rates() {
  const { products, marts, productsLoading, catalogFailed } = useStorefront();
  const { region } = useRegion();
  const materials = useMemo(() => ratesByMaterial(products, region, findMart(marts, "tmt")), [products, region, marts]);
  const district = region?.name || "Varanasi";
  const loading = productsLoading && materials.length === 0;
  // Rates kept from an earlier visit are on screen until the new ones are in: they get no date and can't be sent on
  const isToday = !productsLoading && !catalogFailed;
  const status = catalogFailed ? "Couldn't check for new rates" : isToday ? indiaDate() : "Checking today's rates";
  usePageTitle(`Aaj ka rate: today's cement, TMT, sand and paint prices in ${district}`);

  const message = [`Today's rates in ${district}, ${indiaDate()}`, ...materials.map(rateInWords), shareUrl("/rates")].join("\n");

  return (
    <div data-storefront className="min-h-screen w-full max-w-full overflow-x-clip bg-white">
      <div className="hidden lg:block"><Navbar /></div>
      <MobileHeader title="Aaj ka rate" titleAs="p" />

      <main className={`bc-fade-in mx-auto max-w-6xl px-4 sm:px-6 sm:pt-5 lg:pt-6 ${Capacitor.isNativePlatform() ? "pb-28" : "pb-14 lg:pb-16"}`}>
        {loading || materials.length > 0 ? (
          <>
            {/* On phones the board runs from edge to edge, right under the header */}
            <div className="-mx-4 sm:mx-0"><TodaysRates materials={materials} district={district} status={status} loading={loading} /></div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:mt-5">
              <p className="max-w-[60ch] text-sm leading-snug text-slate-600">The lowest price you can order at, from shops in {district}. Other sizes and smaller quantities can cost more.</p>
              <a
                href={whatsAppShare(message)} target="_blank" rel="noopener noreferrer"
                className={`inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-[15px] font-semibold text-navy-950 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-cement-50 active:scale-[0.98] ${isToday ? "" : "invisible"}`}
              >
                <WhatsAppIcon className="h-5 w-5 text-[#1DA851]" />
                Send today's rates
              </a>
            </div>
            {!loading && (
              <div className="mt-9 grid gap-x-14 gap-y-10 lg:mt-12 lg:grid-cols-2 lg:gap-y-12">
                {PLACES.map((keys) => materials.filter((m) => keys.includes(m.key))).filter((list) => list.length > 0).map((list) => (
                  <div key={list[0].key} className="min-w-0 space-y-10">{list.map((m) => <RateList key={m.key} material={m} />)}</div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="pt-4 sm:pt-0">
            <h1 className="sr-only">Today's rates in {district}</h1>
            {catalogFailed ? <CatalogRetry /> : <EmptyState icon={StoreIcon} title={`No rates in ${district} yet`} description="Local shops are being added. Please check back soon." actionLabel="See all materials" actionTo="/categories" />}
          </div>
        )}
        <RowLink to="/calculator" title="Home price calculator" icon={<WorkIcon work="house" className="h-9 w-9" />} className="mt-10 lg:mt-12">What your house will cost at today's rates</RowLink>
      </main>

      {!Capacitor.isNativePlatform() && <Footer />}
    </div>
  );
}
