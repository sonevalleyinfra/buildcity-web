import { useState } from "react";
import { Link } from "react-router-dom";
import OfferSheet from "./OfferSheet";
import { CheckIcon, WhatsAppIcon } from "../ui/Icons";
import ProductPhoto from "../ui/ProductPhoto";
import { TMT_SHOP_PATH } from "../../config/marts";
import { whatsAppShare } from "../../config/site";
import { useStorefront } from "../../context/AdminContext";
import { useCart } from "../../context/CartContext";
import { useRegion } from "../../context/RegionContext";
import { HINDI } from "../../data/hindiWords";
import { needKey, needName, needOffers, needQty } from "../../utils/estimateOffers";
import { findMart } from "../../utils/martMinimum";
import { rupees } from "../../utils/priceDisplay";

const HINDI_OF = { cement: HINDI.cement, tmt: HINDI.tmt, sand: HINDI.sand, gitti: HINDI.gitti, bricks: HINDI.bricks, paint: HINDI.paint };
const SHORT_NAME = { cement: "cement", tmt: "TMT", sand: "sand", gitti: "gitti", bricks: "bricks", paint: "paint" };
const whole = (n) => `₹${rupees(Math.round(n))}`;
const inWords = (list) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
const MOST_NAMED = 4;

/**
 * What a job or a list costs here today, then what it needs (utils/estimateOffers.js) with the way to order each part.
 * title: the job and its size in words, for the message to send. size: how much it is for. children: more under the price.
 * A need's `said` is how the customer wrote it.
 */
export default function NeedList({ needs, title, link, size, children }) {
  const { products, marts, productsLoading } = useStorefront();
  const { region } = useRegion();
  const { addItem, addTmt } = useCart();
  const [picked, setPicked] = useState({}); // material and kind -> the product the customer chose for it
  const [added, setAdded] = useState({}); // the same key -> what was put in the cart, so a changed size can be added again
  const [choosing, setChoosing] = useState(null);

  const tmtMart = findMart(marts, "tmt");
  const district = region?.name || "Varanasi";
  const rows = needs.map((need) => {
    const key = needKey(need);
    const offers = needOffers(need, products, region, tmtMart);
    const offer = offers.find((o) => o.product.id === (picked[key] || need.productId)) || offers[0] || null;
    return { key, need, offers, offer, name: needName(need, needs), stamp: offer && `${offer.product.id} ${offer.buy}` };
  });
  const loading = productsLoading && rows.every((r) => !r.offer);

  const canAdd = (row) => Boolean(row.offer?.lines || row.offer?.sizes);
  const isAdded = (row) => added[row.key] === row.stamp;
  const add = (list) => {
    list.forEach(({ offer }) => {
      offer.sizes?.forEach(({ mm, qty }) => addTmt(offer.product, mm, qty));
      offer.lines?.forEach((line) => addItem(line.item, line.qty));
    });
    setAdded((now) => ({ ...now, ...Object.fromEntries(list.map((row) => [row.key, row.stamp])) }));
  };

  const toAdd = rows.filter(canAdd);
  const left = toAdd.filter((row) => !isAdded(row));
  const priced = rows.filter((row) => row.offer);
  const cost = priced.reduce((sum, row) => sum + row.offer.cost, 0);
  const shortNames = (list) => inWords([...new Set(list.map((row) => SHORT_NAME[row.need.material] || row.name))]);
  const mainNames = left.every((row) => SHORT_NAME[row.need.material]) && new Set(left.map((row) => row.need.material)).size <= MOST_NAMED;
  const without = priced.length < rows.length ? `, without ${shortNames(rows.filter((row) => !row.offer))}` : "";
  const open = rows.find((row) => row.key === choosing);

  const message = [
    title,
    ...rows.map((row) => `${row.name}: ${needQty(row.need)}${row.need.sizes ? ` (${row.need.sizes.map(({ mm, kg }) => `${mm} mm ${rupees(Math.ceil(kg))} kg`).join(", ")})` : ""}`),
    ...(cost > 0 ? [`About ${whole(cost)} at today's rates in ${district}${without}. Delivery extra.`] : []),
    link,
  ].join("\n");

  return (
    <div data-testid="need-list">
      {(cost > 0 || loading) && (
        <div className="mb-6 rounded-2xl bg-navy-950 px-4 pb-3.5 pt-3 text-white sm:px-5 sm:pb-4 sm:pt-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-base font-semibold">Material cost</h2>
            <p className="rate shrink-0 text-[38px]" aria-live="polite" data-testid="need-total">
              {loading ? <span className="block h-[38px] w-28 animate-pulse rounded-lg bg-white/10" /> : whole(cost)}
            </p>
          </div>
          <p className="mt-1.5 text-[13px] leading-snug text-slate-300 tabular-nums">
            {size ? `For ${size}, at` : "At"} today's rates in {district}{loading ? "" : without}. Delivery is added in the cart.
          </p>
          {children}
        </div>
      )}
      <ul className="divide-y divide-cement-200">
        {rows.map((row) => (
          <Need
            key={row.key} row={row} loading={loading} district={district} added={isAdded(row)}
            onAdd={canAdd(row) ? () => add([row]) : null} onChange={row.offers.length > 1 ? () => setChoosing(row.key) : null}
            tmtPath={tmtMart?.isActive ? TMT_SHOP_PATH : null}
          />
        ))}
      </ul>

      <div className="mt-1 border-t-2 border-navy-950 pt-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          {left.length > 1 && (
            <button type="button" onClick={() => add(left)} className="min-h-12 flex-1 cursor-pointer rounded-xl bg-brand-600 px-4 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]">
              {mainNames ? `Add ${shortNames(left)} to cart` : `Add all ${left.length} to cart`}
            </button>
          )}
          {left.length === 0 && toAdd.length > 0 && (
            <Link to="/cart" className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-brand-600 px-4 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700 active:scale-[0.98]">
              View cart
            </Link>
          )}
          <a
            href={whatsAppShare(message)} target="_blank" rel="noopener noreferrer"
            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 text-[15px] font-semibold text-navy-950 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-cement-50 active:scale-[0.98]"
          >
            <WhatsAppIcon className="h-5 w-5 text-[#1DA851]" />
            Send this list
          </a>
        </div>
      </div>

      <OfferSheet
        open={Boolean(open)} title={open ? `${open.name}, ${needQty(open.need)}` : ""} offers={open?.offers || []} chosenId={open?.offer?.product.id}
        onClose={() => setChoosing(null)}
        onChoose={(id) => {
          setPicked((now) => ({ ...now, [choosing]: id }));
          setChoosing(null);
        }}
      />
    </div>
  );
}

function Need({ row, loading, district, added, onAdd, onChange, tmtPath }) {
  const { need, offer, name } = row;
  return (
    <li className="py-4 first:pt-0" data-need={row.key}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-baseline gap-x-2 text-[15px] font-semibold text-navy-950">
            {name}
            {HINDI_OF[need.material] && <span lang="hi" className="hindi text-[17px] font-semibold leading-none text-brand-600">{HINDI_OF[need.material]}</span>}
          </h3>
          {need.said && <p className="mt-0.5 break-words text-[13px] leading-snug text-slate-600">“{need.said}”</p>}
          <p className="rate mt-1.5 text-[32px] text-navy-950">{needQty(need)}</p>
        </div>
        {offer && <p className="rate shrink-0 pt-0.5 text-[22px] text-navy-950">{whole(offer.cost)}</p>}
      </div>

      {loading && !offer && <span className="bc-skeleton mt-3 block h-14 w-full rounded-xl" />}
      {!loading && !offer && (
        <p className="mt-2 text-sm text-slate-600">{need.material === "bricks" ? "Bricks aren't on BuildCity yet. Ask your local kiln." : `Not on sale in ${district} right now.`}</p>
      )}
      {offer && (
        <div className="mt-3 flex items-center gap-3">
          <Link to={`/product/${offer.product.id}`} className="block h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-cement-100" tabIndex={-1} aria-hidden="true">
            <ProductPhoto product={offer.product} widths={[112, 160]} sizes="56px" className="h-full w-full object-contain mix-blend-multiply" />
          </Link>
          <div className="min-w-0 flex-1 text-sm leading-snug">
            <p className="line-clamp-2 font-medium text-navy-950">{offer.product.name}</p>
            <p className="mt-0.5 text-[13px] text-slate-600 tabular-nums">
              {offer.buy}
              {offer.note && <span className={`block ${offer.short ? "text-amber-800" : "text-slate-600"}`}>{offer.note}</span>}
            </p>
            {onChange && (
              <button type="button" onClick={onChange} aria-label={`Change ${name.toLowerCase()} product`} className="-my-1 inline-flex min-h-9 cursor-pointer items-center text-[13px] font-semibold text-brand-700 underline decoration-brand-300 underline-offset-4 hover:text-brand-600">
                Change
              </button>
            )}
          </div>
          {onAdd ? (
            <button
              type="button" onClick={onAdd} disabled={added} aria-label={added ? `${name} added to cart` : `Add ${name.toLowerCase()} to cart`}
              className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors ${
                added ? "bg-emerald-50 text-emerald-700" : "cursor-pointer bg-cement-100 text-navy-950 hover:bg-cement-200 active:scale-[0.97]"
              }`}
            >
              {added && <CheckIcon className="h-4 w-4" strokeWidth={2.4} />}
              {added ? "Added" : "Add"}
            </button>
          ) : (
            <Link to={(need.material === "tmt" && tmtPath) || `/product/${offer.product.id}`} className="inline-flex h-11 shrink-0 items-center rounded-xl bg-cement-100 px-4 text-sm font-semibold text-navy-950 transition-colors hover:bg-cement-200 active:scale-[0.97]">
              {need.material === "tmt" ? "Choose sizes" : "View"}
            </Link>
          )}
        </div>
      )}
    </li>
  );
}
