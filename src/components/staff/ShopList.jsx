import { useState } from "react";
import { countLabel } from "../../utils/priceDisplay";
import { ProductRowSkeleton } from "../listing/ListingParts";
import { CheckIcon, PlusIcon, SearchIcon, StoreIcon } from "../../pages/vendor/ui/icons";
import { Button, Card, Chip, ChipRow, EmptyState, PageHeader, SearchField } from "../../pages/vendor/ui/primitives";
import { shopStatus, signUpAddress } from "./staffCheck";
import StaffRow, { RowButton } from "./StaffRow";

const STATUS = {
  APPROVED: { label: "Active", tone: "good" },
  PENDING: { label: "Waiting for approval", tone: "waiting" },
  SUSPENDED: { label: "Suspended", tone: "off" },
};
const FILTERS = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Waiting", dot: "bg-amber-400" },
  { key: "APPROVED", label: "Active" },
  { key: "SUSPENDED", label: "Suspended" },
];

/**
 * The shops a district rep or the admin looks after, those waiting for approval first.
 * countOf(shop): how many products it lists. busy: { id, action } of the save that is running, action a status or "DELETE".
 * showDistrict: the admin sees several districts, and the commission on record. mixesPaint(shop), onColours(shop): for the
 * admin too, what a shop with paints asks for a mixed colour.
 */
export default function ShopList({ subtitle, vendors, countOf, loading, showDistrict, emptyText, onAdd, onEdit, onAddProducts, mixesPaint, onColours, onStatus, onDelete, busy }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const isIn = (key) => (shop) => key === "ALL" || shopStatus(shop) === key;
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = vendors
    .filter(isIn(filter))
    .filter((v) => {
      const text = [v.shopName, v.ownerName, v.phone, showDistrict && v.regionName].join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => (shopStatus(b) === "PENDING") - (shopStatus(a) === "PENDING"));
  const allActive = vendors.every(isIn("APPROVED"));
  const addButton = <Button size="sm" onClick={onAdd}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add vendor</Button>;

  return (
    <div>
      <PageHeader title="Vendors" subtitle={subtitle} actions={vendors.length > 0 && addButton} />
      {vendors.length > 0 && (
        <div className="mb-4 space-y-3">
          <SearchField value={search} onChange={setSearch} placeholder="Search shop, owner or phone" />
          {!allActive && (
            <ChipRow>
              {FILTERS.map(({ key, label, dot }) => {
                const count = vendors.filter(isIn(key)).length;
                return <Chip key={key} active={filter === key} onClick={() => setFilter(key)} count={count} dot={count > 0 ? dot : undefined}>{label}</Chip>;
              })}
            </ChipRow>
          )}
        </div>
      )}
      <Card className="overflow-hidden">
        {loading && vendors.length === 0 ? (
          <div className="divide-y divide-slate-100">{[0, 1, 2].map((n) => <ProductRowSkeleton key={n} />)}</div>
        ) : vendors.length === 0 ? (
          <EmptyState icon={StoreIcon} title="No shops yet" description={emptyText} action={addButton} />
        ) : shown.length === 0 ? (
          <EmptyState icon={SearchIcon} title="No shop found" description={words.length > 0 ? `Nothing matches “${search.trim()}”.` : undefined} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((shop) => {
              const status = shopStatus(shop);
              const isBusy = busy?.id === shop.id;
              const row = { disabled: isBusy };
              const working = (action) => isBusy && busy.action === action;
              return (
                <StaffRow
                  key={shop.id} name={shop.shopName} status={STATUS[status] || { label: status, tone: "waiting" }} phone={shop.phone}
                  about={[shop.ownerName, showDistrict && shop.regionName, countLabel(countOf(shop), "product"), showDistrict && `${shop.commissionRate ?? 10}% commission`].filter(Boolean).join(", ")}
                  note={signUpAddress(shop) && `Address: ${signUpAddress(shop)}`}
                >
                  {status === "APPROVED" ? (
                    <RowButton onClick={() => onAddProducts(shop)}>Add products</RowButton>
                  ) : (
                    <RowButton {...row} tone="good" working={working("APPROVED")} icon={<CheckIcon className="h-4 w-4" strokeWidth={2.25} />} onClick={() => onStatus(shop, "APPROVED")}>
                      {status === "PENDING" ? "Approve" : "Reinstate"}
                    </RowButton>
                  )}
                  <RowButton onClick={() => onEdit(shop)} aria-label={`Edit ${shop.shopName}`}>Edit</RowButton>
                  {mixesPaint?.(shop) && <RowButton onClick={() => onColours(shop)} aria-label={`Mixed colours of ${shop.shopName}`}>Mixed colours</RowButton>}
                  {status !== "SUSPENDED" && <RowButton {...row} tone="quiet" working={working("SUSPENDED")} onClick={() => onStatus(shop, "SUSPENDED")}>Suspend</RowButton>}
                  <RowButton {...row} tone="delete" working={working("DELETE")} onClick={() => onDelete(shop)} aria-label={`Delete ${shop.shopName}`}>Delete</RowButton>
                </StaffRow>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
