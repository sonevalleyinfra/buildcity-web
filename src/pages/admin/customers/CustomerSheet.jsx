import { useState } from "react";
import { telLink } from "../../../components/orders/OrderParts";
import PassbookRows from "../../../components/profile/PassbookRows";
import { formatOrderNumber } from "../../../utils/formatId";
import { countLabel, rupees } from "../../../utils/priceDisplay";
import { PhoneIcon } from "../../vendor/ui/icons";
import { Button, Sheet, Spinner, StatusBadge } from "../../vendor/ui/primitives";
import { shortDateTime } from "../../vendor/ui/time";
import BalanceSheet from "./BalanceSheet";
import { addressText, customerName } from "./customerText";
import useCustomerWallet from "./useCustomerWallet";

const FEW = 5;

function Part({ title, action, children }) {
  return (
    <section className="border-t border-cement-200 py-5 first:border-t-0 first:pt-0">
      <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-navy-950">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Orders({ orders, count }) {
  if (count === 0) return <p className="text-[15px] text-slate-600">None yet.</p>;
  return (
    <ul className="divide-y divide-cement-200">
      {orders.map((order) => (
        <li key={order.id} className="flex items-center justify-between gap-3 py-2.5 tabular-nums">
          <span className="min-w-0">
            <span className="block text-[15px] font-medium text-navy-950">{formatOrderNumber(order)}</span>
            <span className="block text-[13px] text-slate-600">{shortDateTime(order.createdAt)}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="mb-1 block text-[15px] font-semibold text-navy-950">₹{rupees(order.totalAmount)}</span>
            <StatusBadge status={order.status} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Passbook({ entries }) {
  const [isLong, setIsLong] = useState(false);
  if (entries.length === 0) return <p className="text-[15px] text-slate-600">Nothing has come in or gone out yet.</p>;
  return (
    <>
      <PassbookRows entries={isLong ? entries : entries.slice(0, FEW)} />
      {entries.length > FEW && !isLong && <Button variant="secondary" onClick={() => setIsLong(true)} className="mt-2 w-full">Show all {entries.length}</Button>}
    </>
  );
}

function Invites({ network: { user, referrer, referees } }) {
  return (
    <div className="space-y-3 text-[15px] leading-snug text-slate-700">
      <p>{user.referralCode ? <>Their code is <strong className="font-semibold tracking-wide text-navy-950">{user.referralCode}</strong>.</> : "They have no code of their own yet."}</p>
      <p>{referrer ? <>{customerName(referrer)} ({referrer.phone}) brought them in.</> : "They came by themselves."}</p>
      {referees.length > 0 && (
        <div>
          <p>They brought in {countLabel(referees.length, "customer")}:</p>
          <ul className="mt-1 divide-y divide-cement-200">
            {referees.map((person) => (
              <li key={person.id} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0 break-words font-medium text-navy-950">{customerName(person)} <span className="font-normal tabular-nums text-slate-600">{person.phone}</span></span>
                <span className="shrink-0 text-[13px] text-slate-600">{person.orderCount > 0 ? countLabel(person.orderCount, "order") : "No orders"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * All about one customer: address, orders, wallet with its passbook, and who brought whom.
 * onBalance(newBalance, text) after the wallet was changed; onDelete() asks before it deletes the account.
 */
export default function CustomerSheet({ customer, onBalance, onDelete, isDeleting, onClose }) {
  const { wallet, network, failed, reload } = useCustomerWallet(customer.id);
  const [isChanging, setIsChanging] = useState(false);
  const name = customerName(customer);
  const orderCount = customer._count?.orders || 0;
  const balance = Number(wallet?.user.walletBalance ?? customer.walletBalance) || 0;
  const saved = (newBalance, text) => {
    setIsChanging(false);
    onBalance(newBalance, text);
    reload();
  };

  return (
    <Sheet title={name} subtitle={`Customer since ${shortDateTime(customer.createdAt).split(",")[0]}`} size="lg" fullHeightMobile onClose={onClose}>
      <div className="px-4 py-5 sm:px-5">
        <Part title="Contact" action={<Button as="a" variant="secondary" size="sm" href={telLink(customer.phone)}><PhoneIcon className="h-4 w-4" />Call {customer.phone}</Button>}>
          {customer.addresses?.length > 0 ? (
            <ul className="space-y-1.5 text-[15px] leading-snug text-slate-700">{customer.addresses.map((a) => <li key={a.id} className="break-words">{addressText(a)}</li>)}</ul>
          ) : (
            <p className="text-[15px] text-slate-600">No address saved yet.</p>
          )}
          {customer.email && <p className="mt-1.5 break-words text-[15px] text-slate-700">{customer.email}</p>}
        </Part>

        <Part title={orderCount > customer.orders.length ? `Latest ${customer.orders.length} of ${orderCount} orders` : "Orders"}><Orders orders={customer.orders} count={orderCount} /></Part>

        <Part title="Wallet" action={<Button variant="secondary" size="sm" disabled={!wallet} onClick={() => setIsChanging(true)}>Change balance</Button>}>
          <p className="rate mb-1 text-[32px] text-navy-950">₹{rupees(balance)}</p>
          {wallet ? (
            <Passbook entries={wallet.transactions} />
          ) : failed ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              The passbook couldn&apos;t be loaded.
              <Button variant="secondary" size="sm" onClick={reload}>Try again</Button>
            </div>
          ) : (
            <div role="status" aria-label="Loading the passbook" className="space-y-2">{[0, 1].map((n) => <div key={n} className="vd-skeleton h-11 rounded-lg" />)}</div>
          )}
        </Part>

        {network && <Part title="Invites"><Invites network={network} /></Part>}

        <Part title="Account">
          <Button variant="danger" disabled={isDeleting} onClick={onDelete}>{isDeleting && <Spinner />}Delete account</Button>
        </Part>
      </div>
      {isChanging && <BalanceSheet customer={customer} name={name} balance={balance} onSaved={saved} onClose={() => setIsChanging(false)} />}
    </Sheet>
  );
}
