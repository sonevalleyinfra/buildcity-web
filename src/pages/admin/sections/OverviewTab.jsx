import { CardTitle, countText, Greeting, LatestOrders, LinkRows, WaitingForYou } from "../../../components/staff/OverviewParts";
import WaitingOrdersNotice from "../../../components/WaitingOrdersNotice";
import { cx, inr, ORDER_STATUS } from "../../vendor/ui/format";
import { Card } from "../../vendor/ui/primitives";

function StatusBar({ byStatus }) {
  const parts = ["PENDING", "PROCESSING", "OUT_FOR_DELIVERY", "DELIVERED", "COMPLETED", "CANCELLED"].map((key) => ({ key, ...ORDER_STATUS[key], count: Number(byStatus[key] || 0) })).filter((p) => p.count > 0);
  const total = parts.reduce((sum, p) => sum + p.count, 0);
  if (total === 0) return null;
  return (
    <div className="border-t border-slate-100 px-4 py-4 sm:px-5">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {parts.map((p) => <span key={p.key} className={p.dot} style={{ width: `${(p.count / total) * 100}%` }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-700">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span className={cx("h-2 w-2 rounded-full", p.dot)} aria-hidden="true" />
            {p.label} <span className="font-semibold tabular-nums text-navy-950">{countText(p.count)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The admin's first screen: what waits for a decision, then how the business stands. todo: [{ label, count, tab, filter }];
 * figures: { revenue, delivered, byStatus, rows: [{ label, value, tab }] }. onOpen(tab, filter) leads to a screen.
 */
export default function OverviewTab({ name, orders, todo, figures, isLoading, onOpen }) {
  return (
    <div className="space-y-4">
      <Greeting name={name} />
      <WaitingOrdersNotice orders={orders} onOpen={() => onOpen("orders", "PENDING")} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-4">
          <WaitingForYou todo={todo.map((t) => ({ ...t, onClick: () => onOpen(t.tab, t.filter) }))} isLoading={isLoading} />
          <LinkRows title="BuildCity so far" rows={figures.rows.map((row) => ({ ...row, onClick: () => onOpen(row.tab) }))} />
        </div>
        <Card className="overflow-hidden">
          <CardTitle>Delivered sales</CardTitle>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 px-4 pb-4 sm:px-5">
            <span className="text-[28px] font-semibold leading-tight tracking-tight tabular-nums text-navy-950 md:text-[32px]">{inr(figures.revenue)}</span>
            <span className="text-sm text-slate-600">from {figures.delivered === 1 ? "1 order" : `${countText(figures.delivered)} orders`}</span>
          </p>
          <StatusBar byStatus={figures.byStatus} />
          <div className="border-t border-slate-100">
            <LatestOrders orders={orders} isLoading={isLoading} onAll={() => onOpen("orders")} />
          </div>
        </Card>
      </div>
    </div>
  );
}
