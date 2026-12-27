import { useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import useSaveAction from "../../utils/useSaveAction";
import { formatShortId } from "../../utils/formatId";
import LoadMoreButton from "../../components/LoadMoreButton";
import { PinIcon, RefreshIcon, SearchIcon } from "../../components/ui/Icons";

const addressText = (user) => {
  const a = user.addresses?.[0];
  return a ? [a.street, a.city, a.state, a.pincode].filter(Boolean).join(", ") : "";
};

/** Admin: customer accounts with their latest address and number of orders */
export default function CustomersTab() {
  const { users = [], usersPage, loadingMoreUsers, loadMoreUsers, removeCustomer, fetchCloudData } = useAdmin();
  const { showAlert, showConfirm } = useAlert();
  const { busy, run } = useSaveAction();
  const [searchTerm, setSearchTerm] = useState("");

  const query = searchTerm.toLowerCase().trim();
  const found = users.filter((u) => (!u.role || u.role === "CUSTOMER") && `${u.name || ""} ${u.phone || ""} ${addressText(u)}`.toLowerCase().includes(query));

  const askDelete = (u) => showConfirm({
    title: "Delete customer account?",
    message: `${u.name || "This customer"} (${u.phone}) will lose the account, saved addresses and any wallet money. This can't be undone. Past orders stay in your records without the name, number or street. An account with open orders can't be deleted.`,
    type: "error",
    confirmText: "Delete account",
    onConfirm: async () => {
      if (await run(u.id, () => removeCustomer(u.id), "Not deleted")) showAlert({ title: "Customer deleted", message: `The account of ${u.phone} is deleted.`, type: "success" });
    },
  });

  return (
    <div className="space-y-4 font-sans">
      {/* Header & Quick Stats */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 flex items-center gap-2">
            <span>Customers</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Registered customer accounts, their site addresses and order activity.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              fetchCloudData();
              showAlert({ title: "Refreshing", message: "Loading the latest customer accounts and addresses.", type: "info" });
            }}
            className="bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-xs px-3.5 py-2 rounded-xl border border-brand-200 shadow-2xs active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5"
          >
            <RefreshIcon className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Totals over every customer, counted by the server */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          ["Registered customers", usersPage?.customers],
          ["With a saved address", usersPage?.withAddress],
          ["Have placed orders", usersPage?.withOrders],
        ].map(([label, count]) => (
          <div key={label} className="bg-white border border-slate-200/90 rounded-xl p-3.5">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="text-xl font-semibold text-navy-950 mt-0.5 tabular-nums">{count ?? "…"}</p>
          </div>
        ))}
      </div>

      {/* Search Input */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"><SearchIcon className="h-[1em] w-[1em]" /></span>
          <input
            type="text"
            placeholder="Search customer by name, mobile phone, address, city, or pincode..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 text-xs font-medium border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 outline-none focus:border-brand-500 focus:bg-white transition-all"
          />
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
              <tr>
                <th className="whitespace-nowrap p-3.5 pl-4">Customer Details</th>
                <th className="whitespace-nowrap p-3.5">Mobile Phone</th>
                <th className="whitespace-nowrap p-3.5">Full Delivery Address</th>
                <th className="whitespace-nowrap p-3.5">Orders & Activity</th>
                <th className="whitespace-nowrap p-3.5">Registered Date</th>
                <th className="whitespace-nowrap p-3.5 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {found.map((u) => {
                const address = addressText(u);
                const orderCount = u._count?.orders ?? 0;

                return (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 pl-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-semibold text-xs flex items-center justify-center border border-brand-200 shrink-0">
                            {(u.name || u.phone || "C").charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-navy-900 text-xs tracking-tight">{u.name || "Customer Account"}</p>
                            <p className="text-[11px] text-slate-400 font-mono">{formatShortId(u.id, "CUS")}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 font-semibold text-slate-800 font-mono" data-label="Mobile">
                        {u.phone}
                      </td>
                      <td className="p-3.5 max-w-xs" data-label="Address">
                        <div className="flex items-start gap-1.5 text-xs text-navy-900 font-medium leading-snug">
                          <span className="text-sm shrink-0"><PinIcon className="h-[1em] w-[1em]" /></span>
                          <span className={!address ? "text-slate-400 italic" : "font-semibold text-slate-800"}>
                            {address || "No address yet"}
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5" data-label="Orders">
                        <div className="flex items-center gap-2 text-[11px] font-semibold">
                          <span className="bg-emerald-50 text-emerald-800 px-2.5 py-0.5 rounded border border-emerald-200">
                            {orderCount} {orderCount === 1 ? "order" : "orders"}
                          </span>
                        </div>
                      </td>
                      <td className="p-3.5 text-slate-500 font-medium text-[11px]" data-label="Registered">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Recently"}
                      </td>
                      <td className="p-3.5 pr-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <a
                            href={`tel:${u.phone}`}
                            className="inline-flex items-center gap-1 bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold text-[11px] px-2.5 py-1.5 rounded-lg border border-brand-200 transition-colors"
                          >
                            Call
                          </a>
                          <button
                            type="button"
                            disabled={busy === u.id}
                            onClick={() => askDelete(u)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                          >
                            {busy === u.id ? (
                              <>
                                <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                                Deleting...
                              </>
                            ) : (
                              "Delete"
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                );
              })}
              {found.length === 0 && (
                <tr>
                  <td data-empty colSpan={6} className="p-10 text-center text-sm text-slate-500">
                    {searchTerm.trim() ? `No loaded customers match “${searchTerm.trim()}”.` : "No customer accounts yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <LoadMoreButton
          hasMore={Boolean(usersPage?.hasMore)}
          loading={loadingMoreUsers}
          onClick={loadMoreUsers}
          label="Load more customers"
        />
      </div>
    </div>
  );
}
