import { useState } from "react";
import AddListing from "../../components/listing/AddListing";
import EditListing from "../../components/listing/EditListing";
import ListingReview from "../../components/listing/ListingReview";
import { isOpenOrder, salesOf } from "../../components/orders/orderList";
import StaffOrders from "../../components/orders/StaffOrders";
import AccountTab from "../../components/staff/AccountTab";
import { LinkRows } from "../../components/staff/OverviewParts";
import PartnerShell from "../../components/staff/PartnerShell";
import ShopList from "../../components/staff/ShopList";
import { shopStatus } from "../../components/staff/staffCheck";
import StaffSheet from "../../components/staff/StaffSheet";
import useConvertQuestion from "../../components/staff/useConvertQuestion";
import usePhoneMessages from "../../components/staff/usePhoneMessages";
import useShopActions from "../../components/staff/useShopActions";
import useNotice from "../../components/ui/useNotice";
import { useAdmin } from "../../context/AdminContext";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrderContext";
import { countLabel } from "../../utils/priceDisplay";
import useDashboardTab from "../vendor/hooks/useDashboardTab";
import { inr } from "../vendor/ui/format";
import { OrdersIcon, PackageIcon, PlusIcon, ReturnIcon, StoreIcon, UserIcon } from "../vendor/ui/icons";
import { Button } from "../vendor/ui/primitives";
import { reviewStatus } from "../vendor/utils/listingState";
import ReturnDesk from "./returns/ReturnDesk";
import useReturnDesk from "./returns/useReturnDesk";

const TABS = ["orders", "listings", "vendors", "returns", "profile"];

/** The district rep looks after the orders, shops, listings and returns of one district; the server sends only those */
export default function DrDashboard() {
  const { user, logout } = useAuth();
  const { drs, vendors, products, productsLoading, masterProducts, regions, addVendor, updateVendor, updateListingApprovalStatus } = useAdmin();
  const { orders, ordersState, ordersSummary, updateOrderStatus, fetchAllOrders, hasMoreOrders, loadingMoreOrders, loadMoreOrders } = useOrders();

  const me = drs.find((d) => d.phone && d.phone === user?.phone) || user?.drInfo || {};
  const regionId = me.regionId || user?.regionId;
  const district = regions.find((r) => r.id === regionId)?.name || me.regionName || user?.regionName || "your district";
  const name = me.name || user?.name || "District rep";

  const [tab, setTab] = useDashboardTab(TABS);
  const [notice, say] = useNotice();
  const [orderFilter, setOrderFilter] = useState("OPEN");
  const [listingFilter, setListingFilter] = useState("ALL");
  // The form that is open: { shop: a vendor, or {} for a new one }, { adding: the shop to start with, or {} } or { listing }
  const [form, setForm] = useState({});
  const closeForm = () => setForm({});
  const confirmConvert = useConvertQuestion();
  const shopActions = useShopActions(say);
  const desk = useReturnDesk({ districtName: district, isOpen: tab === "returns", onSaved: fetchAllOrders });

  const open = orders.filter(isOpenOrder).length;
  const toReview = products.filter((p) => reviewStatus(p) === "PENDING_REVIEW").length;
  const newShops = vendors.filter((v) => shopStatus(v) === "PENDING").length;
  const sales = salesOf(ordersSummary, orders);

  const showOrders = (filter) => {
    setOrderFilter(filter);
    setTab("orders");
  };
  const messages = usePhoneMessages(user?.id, user?.phone, (next) => {
    setOrderFilter("OPEN");
    setListingFilter("ALL"); // those to review come first
    setTab(next);
  });
  const saveShop = async (values) => {
    const { shop } = form;
    const data = { shopName: values.shopName, ownerName: values.ownerName, phone: values.phone, password: values.password };
    if (shop.id) await updateVendor(shop.id, data);
    else await addVendor({ ...data, regionId, regionName: district, districtName: district, status: "APPROVED", commissionRate: 10, addedByDr: `${name} (${district})` }, { confirmConvert });
    say(shop.id ? "Saved." : `${values.shopName} can sign in now with ${values.phone}.`);
    closeForm();
  };

  return (
    <PartnerShell
      role="District rep" name={name} place={`${district} district`} tab={tab} onTab={setTab} messages={messages}
      tabs={[
        { key: "orders", label: "Orders", icon: OrdersIcon, count: open },
        { key: "listings", label: "Listings", icon: PackageIcon, count: toReview, tone: "amber" },
        { key: "vendors", label: "Vendors", icon: StoreIcon, count: newShops, tone: "amber" },
        { key: "returns", label: "Returns", icon: ReturnIcon },
        { key: "profile", label: "Account", icon: UserIcon, onlyMenu: true },
      ]}
      adds={[{ label: "Add vendor", onClick: () => setForm({ shop: {} }) }, { label: "Add listing", onClick: () => setForm({ adding: {} }) }]}
    >
      {tab === "orders" && (
        <StaffOrders
          subtitle={`${countLabel(sales.total, "order")} in ${district}, ${open} open`} orders={orders} summary={ordersSummary} state={ordersState} onRetry={fetchAllOrders}
          filter={orderFilter} onFilter={setOrderFilter} onStatus={(order, status) => updateOrderStatus(order.id, status)} say={say}
          more={{ has: hasMoreOrders, loading: loadingMoreOrders, load: loadMoreOrders }}
        />
      )}

      {tab === "listings" && (
        <ListingReview
          subtitle={`${countLabel(products.length, "product")} in ${district}`} listings={products} masters={masterProducts} loading={productsLoading}
          filter={listingFilter} onFilter={setListingFilter} onReview={(listing, status) => updateListingApprovalStatus(listing.id, status)} onEdit={(listing) => setForm({ listing })}
          actions={<Button size="sm" onClick={() => setForm({ adding: {} })}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add listing</Button>}
        />
      )}

      {tab === "vendors" && (
        <ShopList
          subtitle={`${countLabel(vendors.length, "shop")} in ${district}`} emptyText={`Add the first shop in ${district}. It can sign in straight away.`}
          vendors={vendors} countOf={(shop) => products.filter((p) => p.vendorId === shop.id).length} loading={productsLoading} busy={shopActions.busy}
          onAdd={() => setForm({ shop: {} })} onEdit={(shop) => setForm({ shop })} onAddProducts={(shop) => setForm({ adding: shop })} onStatus={shopActions.setStatus} onDelete={shopActions.remove}
        />
      )}

      {tab === "returns" && <ReturnDesk desk={desk} />}

      {tab === "profile" && (
        <AccountTab facts={[["Name", name], ["Works in", `${district} district`], ["Mobile", user?.phone || me.phone], ["Email", user?.email]]} onLogout={logout}>
          <LinkRows
            title={`${district} so far`}
            rows={[
              { label: "Delivered sales", value: inr(sales.revenue), onClick: () => showOrders("DELIVERED") },
              { label: "Orders", value: sales.total, onClick: () => showOrders("OPEN") },
              { label: "Shops", value: vendors.length, onClick: () => setTab("vendors") },
              { label: "Products", value: products.length, onClick: () => setTab("listings") },
            ]}
          />
        </AccountTab>
      )}

      {form.shop && <StaffSheet kind="shop" person={form.shop.id ? form.shop : undefined} districtName={district} onSend={saveShop} onClose={closeForm} />}
      {form.adding && <AddListing vendors={vendors} shop={form.adding} addedBy={`DR: ${name}`} say={say} onClose={closeForm} />}
      {form.listing && <EditListing listing={form.listing} say={say} onClose={closeForm} />}
      {notice}
    </PartnerShell>
  );
}
