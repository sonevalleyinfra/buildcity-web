import { useState } from "react";
import { ProductRowSkeleton } from "../../../components/listing/ListingParts";
import LoadMoreButton from "../../../components/LoadMoreButton";
import { ChevronRightIcon, UsersIcon } from "../../../components/ui/Icons";
import { useAdmin } from "../../../context/AdminContext";
import { useAlert } from "../../../context/AlertContext";
import { countLabel, rupees } from "../../../utils/priceDisplay";
import useSaveAction from "../../../utils/useSaveAction";
import { Button, Card, EmptyState, PageHeader, SearchField } from "../../vendor/ui/primitives";
import CustomerSheet from "../customers/CustomerSheet";
import { addressText, customerName } from "../customers/customerText";
import useCustomers from "../customers/useCustomers";

function CustomerRow({ customer, onOpen }) {
  const orders = customer._count?.orders || 0;
  const balance = Number(customer.walletBalance) || 0;
  return (
    <li data-testid="customer-row">
      <button type="button" onClick={onOpen} className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 px-4 py-3.5 text-left transition-colors hover:bg-cement-50 sm:px-5 lg:grid-cols-[15rem_minmax(0,1fr)_9rem_auto] lg:gap-x-6">
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold text-navy-950">{customerName(customer)}</span>
          <span className="block text-sm tabular-nums text-slate-700">{customer.phone}</span>
        </span>
        <span className="col-span-3 row-start-2 mt-0.5 truncate text-[13px] text-slate-600 lg:col-span-1 lg:row-start-auto lg:mt-0 lg:text-sm">{addressText(customer.addresses?.[0]) || "No address saved"}</span>
        <span className="text-right text-sm tabular-nums">
          <span className={orders > 0 ? "block font-medium text-navy-950" : "block text-slate-600"}>{orders > 0 ? countLabel(orders, "order") : "No orders"}</span>
          {balance > 0 && <span className="block text-[13px] text-slate-600">₹{rupees(balance)} in wallet</span>}
        </span>
        <ChevronRightIcon className="h-4 w-4 text-slate-400" />
      </button>
    </li>
  );
}

/** Every customer: found by name, number or referral code, and opened for the rest. say(text) shows what was done. */
export default function CustomersTab({ say }) {
  const { usersPage, removeCustomer } = useAdmin();
  const { showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(null);
  const { customers, state, hasMore, loadingMore, loadMore, reload, change, drop } = useCustomers(search);
  const typed = search.trim();

  const remove = (customer) =>
    showConfirm({
      title: "Delete this customer's account?",
      message: `${customerName(customer)} (${customer.phone}) loses the account, the saved addresses and any wallet money. This can't be undone. Past orders stay in your records without the name, number or street. An account with open orders can't be deleted.`,
      type: "error",
      confirmText: "Delete account",
      cancelText: "Keep",
      onConfirm: async () => {
        if (!(await run(customer.id, () => removeCustomer(customer.id), "Not deleted"))) return;
        setOpen(null);
        drop(customer.id);
        say(`The account of ${customer.phone} is deleted.`);
      },
    });
  const balanceChanged = (id, walletBalance, text) => {
    change(id, { walletBalance });
    say(text);
  };

  return (
    <div>
      <PageHeader title="Customers" subtitle={usersPage ? `${countLabel(usersPage.customers, "customer")}. ${usersPage.withAddress} saved an address, ${usersPage.withOrders} have ordered.` : undefined} />
      <SearchField value={search} onChange={setSearch} placeholder="Search name, number or code" />
      <Card className="mt-4 overflow-hidden">
        {state === "failed" ? (
          <EmptyState icon={UsersIcon} title="Customers couldn't be loaded" description="Check your internet connection, then try again." action={<Button variant="secondary" onClick={reload}>Try again</Button>} />
        ) : !customers ? (
          <div className="divide-y divide-slate-100" role="status" aria-label="Loading customers">{[0, 1, 2, 3].map((n) => <ProductRowSkeleton key={n} />)}</div>
        ) : customers.length > 0 ? (
          <ul aria-busy={state === "loading"} className={`divide-y divide-slate-100 transition-opacity ${state === "loading" ? "opacity-50" : ""}`}>
            {customers.map((c) => <CustomerRow key={c.id} customer={c} onOpen={() => setOpen(c)} />)}
          </ul>
        ) : typed ? (
          <EmptyState icon={UsersIcon} title={`No customer matches “${typed}”`} description="Search by name, mobile number or referral code." action={<Button variant="secondary" onClick={() => setSearch("")}>Show all customers</Button>} />
        ) : (
          <EmptyState icon={UsersIcon} title="No customers yet" description="Everyone who signs in on BuildCity shows up here." />
        )}
      </Card>
      {hasMore && state !== "failed" && <LoadMoreButton hasMore loading={loadingMore} onClick={() => run("more", loadMore, "Not loaded")} label="Show more customers" />}
      {open && (
        <CustomerSheet
          key={open.id} customer={open} isDeleting={busy === open.id} onDelete={() => remove(open)} onClose={() => setOpen(null)}
          onBalance={(balance, text) => balanceChanged(open.id, balance, text)}
        />
      )}
    </div>
  );
}
