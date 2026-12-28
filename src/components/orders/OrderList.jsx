import { InboxIcon, SearchIcon } from "../../pages/vendor/ui/icons";
import { Button, Card, Chip, ChipRow, EmptyState, PageHeader, SearchField } from "../../pages/vendor/ui/primitives";
import LoadMoreButton from "../LoadMoreButton";
import { countOf, ordersToShow } from "./orderList";

const GRID = "grid grid-cols-1 items-start gap-4 lg:grid-cols-2";

function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5" aria-hidden="true">
      <div className="flex justify-between"><div className="vd-skeleton h-5 w-40 rounded" /><div className="vd-skeleton h-5 w-20 rounded" /></div>
      <div className="vd-skeleton mt-2.5 h-4 w-52 rounded" />
      <div className="vd-skeleton mt-5 h-20 w-full rounded-xl" />
      <div className="vd-skeleton mt-4 h-11 w-full rounded-xl" />
    </div>
  );
}

/**
 * The page "Orders" of the shop, the district rep and the admin. orders: those loaded; summary: the server's counts over
 * all of them. state: "loading", "ready" or "failed", with onRetry for the last. filters: STAFF_FILTERS or SHOP_FILTERS;
 * filter: the key of the chosen one. filter and search are kept by the page, because a notice can lead to an order.
 * more: { has, loading, load } for the older orders. renderOrder(order) gives a card.
 */
export default function OrderList({ subtitle, notice, orders, summary, state, onRetry, filters, filter, onFilter, search, onSearch, searchHint, more, renderOrder }) {
  const chosen = filters.find((f) => f.key === filter);
  const shown = ordersToShow(orders, chosen, search);
  const isSearching = search.trim() !== "";
  const elsewhere = isSearching && shown.length === 0 ? filters.filter((f) => f !== chosen && ordersToShow(orders, f, search).length > 0) : [];

  return (
    <div>
      <PageHeader title="Orders" subtitle={subtitle} />
      <div className="mb-4 space-y-3">
        {notice}
        <SearchField value={search} onChange={onSearch} placeholder={searchHint} />
        <ChipRow>
          {filters.map((f) => <Chip key={f.key} active={f === chosen} onClick={() => onFilter(f.key)} count={countOf(orders, summary, f)} dot={f.dot}>{f.label}</Chip>)}
        </ChipRow>
      </div>

      {shown.length > 0 ? (
        <div className={GRID}>{shown.map(renderOrder)}</div>
      ) : state === "loading" && orders.length === 0 ? (
        <div className={GRID}>{[0, 1].map((n) => <CardSkeleton key={n} />)}</div>
      ) : (
        <Card>
          {state === "failed" && orders.length === 0 ? (
            <EmptyState icon={InboxIcon} title="Orders couldn't be loaded" description="Check your internet connection, then try again." action={<Button variant="secondary" onClick={onRetry}>Try again</Button>} />
          ) : isSearching ? (
            <EmptyState
              icon={SearchIcon} title={`Nothing matches “${search.trim()}” here`} description={elsewhere.length === 0 && more.has ? "It may be in the older orders, which aren't loaded yet." : undefined}
              action={elsewhere.length > 0 && <div className="flex flex-wrap justify-center gap-2">{elsewhere.map((f) => <Button key={f.key} variant="secondary" onClick={() => onFilter(f.key)}>Look in {f.label}</Button>)}</div>}
            />
          ) : (
            <EmptyState icon={InboxIcon} title={chosen.statuses ? `No ${chosen.label.toLowerCase()} orders` : "No open orders"} description={chosen.statuses ? undefined : "New orders show up here by themselves."} />
          )}
        </Card>
      )}
      {/* Every open order is loaded already; only closed ones come page by page */}
      {(chosen.statuses || isSearching) && <LoadMoreButton hasMore={more.has} loading={more.loading} onClick={more.load} shown={orders.length} total={Number(summary?.totalOrders) || orders.length} />}
    </div>
  );
}
