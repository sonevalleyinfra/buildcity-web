import { useState } from "react";
import { BadgeCheckIcon, CheckIcon, CloseIcon, SearchIcon, StoreIcon } from "../../pages/vendor/ui/icons";
import { ApprovalBadge, Button, Card, Chip, ChipRow, EmptyState, PageHeader, SearchField, Spinner } from "../../pages/vendor/ui/primitives";
import { listingStatus, reviewStatus } from "../../pages/vendor/utils/listingState";
import priceDoubts from "../../utils/priceDoubts";
import { cleanProductImage } from "../../utils/productImage";
import useSaveAction from "../../utils/useSaveAction";
import { Doubts, ListingPrice, ProductRowSkeleton, ProductThumb, stockText } from "./ListingParts";

const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "PENDING_REVIEW", label: "To review", dot: "bg-amber-400" },
  { key: "CHECK", label: "Check price", dot: "bg-rose-500" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
];

function Row({ listing, master, doubts, showDistrict, busy, onReview, onEdit }) {
  const status = reviewStatus(listing);
  const about = [listing.brand, listing.unit].filter(Boolean).join(", ");
  const decide = (next, label, variant, icon) => status !== next && (
    <Button variant={variant} disabled={busy !== null} onClick={() => onReview(listing, next)} className="min-h-11 flex-1 md:min-h-10 md:flex-none">
      {busy === `${next} ${listing.id}` ? <Spinner /> : icon}
      {label}
    </Button>
  );
  return (
    <li data-testid="listing-row" className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[auto_minmax(0,5fr)_minmax(0,6fr)_auto] lg:items-center lg:gap-x-5">
      <ProductThumb src={cleanProductImage(listing)} fallback={cleanProductImage(null, listing.categoryName, listing.name)} alt="" />
      <div className="min-w-0">
        <p className="text-[15px] font-semibold leading-snug text-navy-950">{listing.name}</p>
        {about && <p className="mt-0.5 truncate text-[13px] text-slate-600">{about}</p>}
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-slate-800">
          <StoreIcon className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="truncate">{listing.vendorName}{showDistrict && listing.regionName ? `, ${listing.regionName}` : ""}</span>
        </p>
      </div>
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <ListingPrice listing={listing} suggested={Number(master?.suggestedPrice) || 0} />
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <ApprovalBadge status={listingStatus({ ...listing, approvalStatus: status })} />
          <span className="text-[13px] tabular-nums text-slate-600">{stockText(listing)}</span>
        </div>
        <Doubts texts={doubts} />
      </div>
      <div className="col-span-2 flex gap-2 lg:col-span-1">
        <Button variant="secondary" onClick={() => onEdit(listing)} aria-label={`Edit ${listing.name}`} className="min-h-11 flex-1 md:min-h-10 md:flex-none">Edit</Button>
        {decide("REJECTED", "Reject", "danger", <CloseIcon className="h-4 w-4" strokeWidth={2.25} />)}
        {decide("APPROVED", "Approve", "success", <CheckIcon className="h-4 w-4" strokeWidth={2.25} />)}
      </div>
    </li>
  );
}

/**
 * What the shops want to sell, for the people who approve it: the district rep and the admin. Waiting ones come first,
 * and a price that looks like a slip is pointed out. onReview(listing, status) saves; it may throw an Error to show.
 * filter: a key of FILTERS, kept by the page so that a notice elsewhere can lead here.
 */
export default function ListingReview({ subtitle, listings, masters, loading, filter, onFilter, showDistrict, onReview, onEdit, actions }) {
  const { busy, run } = useSaveAction();
  const [search, setSearch] = useState("");
  const review = (listing, status) => run(`${status} ${listing.id}`, () => onReview(listing, status));

  const masterOf = new Map(masters.map((m) => [m.id, m]));
  const rows = listings.map((listing) => {
    const master = masterOf.get(listing.masterProductId);
    return { listing, master, status: reviewStatus(listing), doubts: priceDoubts(listing, master) };
  });
  const isIn = (key) => (row) => key === "ALL" || (key === "CHECK" ? row.doubts.length > 0 && row.status !== "REJECTED" : row.status === key);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows
    .filter(isIn(filter))
    .filter(({ listing }) => {
      const text = [listing.name, listing.brand, listing.categoryName, listing.vendorName, listing.regionName].join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => (b.status === "PENDING_REVIEW") - (a.status === "PENDING_REVIEW"));

  return (
    <div>
      <PageHeader title="Listings" subtitle={subtitle} actions={actions} />
      <div className="mb-4 space-y-3">
        <SearchField value={search} onChange={setSearch} placeholder="Search product, vendor or brand" />
        <ChipRow>
          {FILTERS.map(({ key, label, dot }) => {
            const count = rows.filter(isIn(key)).length;
            if (key === "CHECK" && count === 0 && filter !== key) return null;
            return <Chip key={key} active={filter === key} onClick={() => onFilter(key)} count={count} dot={count > 0 ? dot : undefined}>{label}</Chip>;
          })}
        </ChipRow>
      </div>
      <Card className="overflow-hidden">
        {loading && listings.length === 0 ? (
          <div className="divide-y divide-slate-100">{[0, 1, 2, 3].map((n) => <ProductRowSkeleton key={n} />)}</div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={words.length > 0 ? SearchIcon : BadgeCheckIcon} title={words.length > 0 ? "No matching listings" : filter === "PENDING_REVIEW" ? "Nothing to review" : "No listings here"}
            description={words.length > 0 || filter !== "PENDING_REVIEW" ? undefined : "New products from shops show up here."}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((row) => <Row key={row.listing.id} {...row} showDistrict={showDistrict} busy={busy} onReview={review} onEdit={onEdit} />)}
          </ul>
        )}
      </Card>
    </div>
  );
}
