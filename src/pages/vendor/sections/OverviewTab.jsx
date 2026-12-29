import { Greeting, LatestOrders, LinkRows, WaitingForYou } from "../../../components/staff/OverviewParts";
import { inr } from "../ui/format";
import { Card } from "../ui/primitives";
import WeeklyActivity from "./WeeklyActivity";

/**
 * The shop's day at a glance: what waits, how the week went, the latest orders. stats: useVendorOrders().stats;
 * problems: useVendorProducts().problems. onOrders(filter), onOrder(order) and onProducts(filter) lead to the other tabs.
 */
export default function OverviewTab({ ownerName, stats, orders, products, problems, isLoading, onOrders, onOrder, onProducts }) {
  const count = (kind) => [...problems.values()].filter((p) => p.kind === kind).length;
  const fix = (kind, one, many) => ({ label: count(kind) === 1 ? one : many, count: count(kind), onClick: () => onProducts("FIX") });
  return (
    <div className="space-y-4">
      <Greeting name={ownerName.trim().split(/\s+/)[0]} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-4">
          <WaitingForYou
            isLoading={isLoading}
            todo={[
              { label: stats.pendingCount === 1 ? "Order to accept" : "Orders to accept", count: stats.pendingCount, onClick: () => onOrders("PENDING") },
              fix("rates", "Product without your rates", "Products without your rates"),
              fix("stock", "Product sold out", "Products sold out"),
              fix("price", "Price that looks wrong", "Prices that look wrong"),
              fix("rejected", "Product not approved", "Products not approved"),
            ]}
          />
          <LinkRows
            title="Your shop so far"
            rows={[
              { label: "Delivered sales", value: inr(stats.totalRevenue), onClick: () => onOrders("DELIVERED") },
              { label: "Orders", value: stats.totalCount, onClick: () => onOrders("OPEN") },
              { label: "Products", value: products.length, onClick: () => onProducts("ALL") },
            ]}
          />
        </div>
        <Card className="overflow-hidden">
          <div className="p-4 sm:p-5">
            <WeeklyActivity orders={orders} />
          </div>
          <div className="border-t border-slate-100">
            <LatestOrders orders={orders} isLoading={isLoading} onAll={() => onOrders("OPEN")} onOpen={onOrder} />
          </div>
        </Card>
      </div>
    </div>
  );
}
