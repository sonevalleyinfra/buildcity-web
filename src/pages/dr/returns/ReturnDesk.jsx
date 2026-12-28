import { useState } from "react";
import { formatOrderNumber } from "../../../utils/formatId";
import { returnedItemText } from "../../../utils/orderActions";
import { inr } from "../../vendor/ui/format";
import { ChevronRightIcon, ReturnIcon } from "../../vendor/ui/icons";
import { Button, Card, EmptyState, Field, PageHeader, Spinner } from "../../vendor/ui/primitives";
import { shortDateTime } from "../../vendor/ui/time";
import ReturnForm from "./ReturnForm";

const FIRST_SHOWN = 15;

/** Which of the customer's delivered orders? */
function OrderChoice({ orders, onChoose }) {
  return (
    <Card className="overflow-hidden">
      <h2 className="px-4 pt-4 text-base font-semibold text-navy-950 sm:px-5">Which of these {orders.length} orders?</h2>
      <ul className="mt-2 divide-y divide-slate-100 pb-1">
        {orders.map((order) => (
          <li key={order.id}>
            <button type="button" onClick={() => onChoose(order)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-cement-50 sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-navy-950">{(order.items || []).map((it) => it.productName).join(", ")}</span>
                <span className="mt-0.5 block text-[13px] text-slate-600">
                  <span className="tabular-nums">{formatOrderNumber(order)}</span>, {order.customer?.name || order.address?.fullName || "Customer"}, {shortDateTime(order.createdAt)}
                </span>
              </span>
              <span className="shrink-0 text-[15px] font-semibold tabular-nums text-navy-950">{inr(order.totalAmount)}</span>
              <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function History({ history, onRetry }) {
  const [shown, setShown] = useState(FIRST_SHOWN);
  const { state, returns } = history;
  return (
    <Card className="overflow-hidden">
      <h2 className="px-4 pt-4 text-base font-semibold text-navy-950 sm:px-5">Recorded returns</h2>
      {returns.length > 0 ? (
        <>
          <ul className="mt-2 divide-y divide-slate-100 pb-1">
            {returns.slice(0, shown).map((ret) => (
              <li key={ret.id} data-testid="return-record" className="flex items-start gap-4 px-4 py-3.5 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[15px] font-medium leading-snug text-navy-950">{(ret.returnItems || []).map(returnedItemText).join(", ")}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-slate-600">
                    <span className="tabular-nums">{formatOrderNumber(ret.order || { id: ret.orderId })}</span>, {ret.customerName || "Customer"}, {shortDateTime(ret.createdAt)}
                  </p>
                  {ret.returnReason && <p className="mt-0.5 break-words text-[13px] leading-snug text-slate-600">{ret.returnReason}</p>}
                  {Number(ret.cashbackDeducted) > 0 && <p className="mt-0.5 text-[13px] leading-snug tabular-nums text-slate-600">Worth {inr(ret.returnAmount)}, less {inr(ret.cashbackDeducted)} cashback</p>}
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-[15px] font-semibold text-navy-950">{inr(ret.netRefundCash || 0)}</p>
                  <p className="text-[13px] text-slate-600">in cash</p>
                </div>
              </li>
            ))}
          </ul>
          {returns.length > shown && <div className="border-t border-slate-100 p-3 text-center"><Button variant="ghost" onClick={() => setShown((n) => n + FIRST_SHOWN)}>Show older returns</Button></div>}
        </>
      ) : state === "loading" ? (
        <div className="space-y-2 p-4 sm:px-5" aria-hidden="true">{[0, 1].map((n) => <div key={n} className="vd-skeleton h-12 rounded-xl" />)}</div>
      ) : state === "failed" ? (
        <EmptyState icon={ReturnIcon} title="Returns couldn't be loaded" description="Check your internet connection, then try again." action={<Button variant="secondary" onClick={onRetry}>Try again</Button>} />
      ) : (
        <p className="px-4 pb-5 pt-2 text-[15px] text-slate-600 sm:px-5">None yet. A return you record is listed here with the cash that was given.</p>
      )}
    </Card>
  );
}

/** Taking material back from a delivered order and working out the refund. desk: useReturnDesk() */
export default function ReturnDesk({ desk }) {
  const { found, order } = desk;
  return (
    <div className="space-y-4">
      <PageHeader title="Returns" subtitle="Take back material from a delivered order" />
      {order ? (
        <ReturnForm key={order.id} desk={desk} />
      ) : (
        <>
          <Card className="p-4 sm:p-5">
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                desk.find();
              }}
            >
              <Field
                label="Customer's mobile number, or the order number" type="search" enterKeyHint="search" autoComplete="off" placeholder="e.g. 261228-4827" value={desk.query} error={found.problem} onChange={(e) => desk.setQuery(e.target.value)}
                action={<Button type="submit" disabled={found.isSearching} className="min-h-12 px-5">{found.isSearching ? <Spinner /> : "Find"}</Button>}
              />
            </form>
          </Card>
          {found.orders.length > 0 && <OrderChoice orders={found.orders} onChoose={desk.choose} />}
        </>
      )}
      <History history={desk.history} onRetry={desk.loadHistory} />
    </div>
  );
}
