import { useEffect, useState } from "react";
import AddListing from "../../components/listing/AddListing";
import EditListing from "../../components/listing/EditListing";
import ListingReview from "../../components/listing/ListingReview";
import { isOpenOrder, salesOf, statusOf } from "../../components/orders/orderList";
import StaffOrders from "../../components/orders/StaffOrders";
import ColorantRatesSheet from "../../components/paint/ColorantRatesSheet";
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
import { readColorantRates } from "../../utils/colorantRates";
import { canHaveColour } from "../../utils/paintCart";
import { countLabel } from "../../utils/priceDisplay";
import priceDoubts from "../../utils/priceDoubts";
import useDashboardTab from "../vendor/hooks/useDashboardTab";
import { PlusIcon } from "../vendor/ui/icons";
import { Button } from "../vendor/ui/primitives";
import { reviewStatus } from "../vendor/utils/listingState";
import { ADMIN_TABS } from "./adminTabs";
import AdminShell from "./AdminShell";
import BannersTab from "./sections/BannersTab";
import CategoriesTab from "./sections/CategoriesTab";
import CouponsTab from "./sections/CouponsTab";
import CustomersTab from "./sections/CustomersTab";
import DistrictsTab from "./sections/DistrictsTab";
import MasterProductsTab from "./sections/MasterProductsTab";
import NotificationsTab from "./sections/NotificationsTab";
import OverviewTab from "./sections/OverviewTab";
import RepsTab from "./sections/RepsTab";
import WalletTab from "./sections/WalletTab";

/** Shops, orders, listings and settings of all districts. Each screen is a section of its own; this holds what they share. */
export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const { drs, vendors, regions, products, masterProducts, productsLoading, usersPage, addDr, updateDr, addVendor, updateVendor, updateListingApprovalStatus, saveColorantRates, fetchCloudData, fetchWalletSettings } = useAdmin();
  const { orders, ordersState, ordersSummary, updateOrderStatus, fetchAllOrders, hasMoreOrders, loadingMoreOrders, loadMoreOrders } = useOrders();

  const [tab, setTab] = useDashboardTab(ADMIN_TABS);
  const [orderFilter, setOrderFilter] = useState("OPEN");
  const [listingFilter, setListingFilter] = useState("ALL");
  const [notice, say] = useNotice();
  const confirmConvert = useConvertQuestion();
  const shopActions = useShopActions(say);
  // The form that is open: { shop } or { rep }, {} in it for a new one, { adding: the shop to start with }, { colours: the shop } or { listing }
  const [form, setForm] = useState({});
  const closeForm = () => setForm({});

  // Orders and the catalogue refresh by themselves after this (OrderContext, AdminContext)
  useEffect(() => {
    fetchCloudData();
    fetchAllOrders();
    fetchWalletSettings();
  }, []);

  const open = (nextTab, filter) => {
    if (nextTab === "orders") setOrderFilter(filter || "OPEN");
    if (nextTab === "listings") setListingFilter(filter || "ALL");
    setTab(nextTab);
  };
  const messages = usePhoneMessages(user?.id, user?.phone, open);

  const saveShop = async (values) => {
    const { shop } = form;
    const commissionRate = Number(values.commissionRate);
    if (shop.id) {
      await updateVendor(shop.id, { shopName: values.shopName, ownerName: values.ownerName, phone: values.phone, password: values.password, commissionRate });
      say("Saved.");
    } else {
      const regionName = regions.find((r) => r.id === values.regionId)?.name;
      await addVendor({ shopName: values.shopName, ownerName: values.ownerName, phone: values.phone, password: values.password, regionId: values.regionId, regionName, districtName: regionName, commissionRate, status: "APPROVED", addedByDr: "Super Admin" }, { confirmConvert });
      say(`${values.shopName} can sign in now with ${values.phone}.`);
    }
    closeForm();
  };
  const saveRep = async (values) => {
    const { rep } = form;
    const data = { name: values.name, phone: values.phone, password: values.password, regionId: values.regionId };
    if (rep.id) await updateDr(rep.id, data);
    else await addDr(data, { confirmConvert });
    say(rep.id ? "Saved." : `${values.name} can sign in now with ${values.phone}.`);
    closeForm();
  };

  const paintsOf = (shop) => products.filter((p) => p.vendorId === shop.id && canHaveColour(p));
  const saveColours = async (rates) => {
    await saveColorantRates(form.colours.id, rates);
    say(`Saved. ${rates.dark ? `Customers can choose a colour for the paints of ${form.colours.shopName}.` : `Customers get the paints of ${form.colours.shopName} only in white.`}`);
    closeForm();
  };

  const newestFirst = [...orders].sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0));
  const sales = salesOf(ordersSummary, orders);
  const customers = usersPage?.customers ?? 0;
  const notAccepted = orders.filter((o) => statusOf(o) === "PENDING").length;
  const toReview = products.filter((p) => reviewStatus(p) === "PENDING_REVIEW").length;
  const newShops = vendors.filter((v) => shopStatus(v) === "PENDING").length;
  const live = products.filter((p) => reviewStatus(p) === "APPROVED");
  const masterOf = new Map(masterProducts.map((m) => [m.id, m]));
  const oddPrices = tab === "overview" ? live.filter((p) => priceDoubts(p, masterOf.get(p.masterProductId)).length > 0).length : 0;

  // Before the first load has worked, a 0 would be a false figure
  const count = (n) => (productsLoading && vendors.length === 0 ? "–" : n);

  const badges = {
    orders: { count: notAccepted, tone: "brand" },
    listings: { count: toReview, tone: "amber" },
    vendors: { count: newShops, tone: "amber" },
    customers: { count: customers, tone: "slate" },
  };

  return (
    <AdminShell tab={tab} onTabChange={setTab} user={user} onLogout={logout} badges={badges} messages={messages}>
      {tab === "overview" && (
        <OverviewTab
          name={user?.name?.split(" ")[0]} orders={newestFirst} isLoading={ordersState === "loading"} onOpen={open}
          todo={[
            { label: notAccepted === 1 ? "order no shop has accepted yet" : "orders no shop has accepted yet", count: notAccepted, tab: "orders", filter: "PENDING" },
            { label: toReview === 1 ? "listing to review" : "listings to review", count: toReview, tab: "listings", filter: "PENDING_REVIEW" },
            { label: newShops === 1 ? "shop to approve" : "shops to approve", count: newShops, tab: "vendors" },
            { label: oddPrices === 1 ? "price that looks wrong" : "prices that look wrong", count: oddPrices, tab: "listings", filter: "CHECK" },
          ]}
          figures={{
            ...sales,
            rows: [
              { label: "Orders", value: sales.total, tab: "orders" },
              { label: "Customers", value: count(customers), tab: "customers" },
              { label: "Products on sale", value: count(live.length), tab: "listings" },
              { label: "Shops", value: count(vendors.filter((v) => shopStatus(v) === "APPROVED").length), tab: "vendors" },
              { label: "District reps", value: count(drs.filter((d) => d.status === "ACTIVE").length), tab: "reps" },
              { label: "Districts open", value: regions.filter((r) => r.isActive).length, tab: "regions" },
            ],
          }}
        />
      )}

      {tab === "orders" && (
        <StaffOrders
          subtitle={`${countLabel(sales.total, "order")} so far, ${orders.filter(isOpenOrder).length} open`} orders={orders} summary={ordersSummary} state={ordersState} onRetry={fetchAllOrders}
          filter={orderFilter} onFilter={setOrderFilter} showDistrict onStatus={(order, status) => updateOrderStatus(order.id, status)} say={say}
          more={{ has: hasMoreOrders, loading: loadingMoreOrders, load: loadMoreOrders }}
        />
      )}

      {tab === "listings" && (
        <ListingReview
          subtitle={`${countLabel(products.length, "product")} from ${countLabel(vendors.length, "shop")}`} listings={products} masters={masterProducts} loading={productsLoading} showDistrict
          filter={listingFilter} onFilter={setListingFilter} onReview={(listing, status) => updateListingApprovalStatus(listing.id, status)} onEdit={(listing) => setForm({ listing })}
          actions={<Button size="sm" onClick={() => setForm({ adding: {} })}><PlusIcon className="h-4 w-4" strokeWidth={2.25} />Add listing</Button>}
        />
      )}

      {tab === "vendors" && (
        <ShopList
          subtitle="They sell on BuildCity. You or the district rep approve them." emptyText="Add the first shop. It can sign in straight away." showDistrict
          vendors={vendors} countOf={(shop) => products.filter((p) => p.vendorId === shop.id).length} loading={productsLoading} busy={shopActions.busy}
          onAdd={() => setForm({ shop: {} })} onEdit={(shop) => setForm({ shop })} onAddProducts={(shop) => setForm({ adding: shop })} mixesPaint={(shop) => paintsOf(shop).length > 0} onColours={(shop) => setForm({ colours: shop })} onStatus={shopActions.setStatus} onDelete={shopActions.remove}
        />
      )}

      {tab === "reps" && <RepsTab onAdd={() => setForm({ rep: {} })} onEdit={(rep) => setForm({ rep })} say={say} />}
      {tab === "customers" && <CustomersTab say={say} />}
      {tab === "products" && <MasterProductsTab say={say} />}
      {tab === "categories" && <CategoriesTab say={say} />}
      {tab === "regions" && <DistrictsTab say={say} />}
      {tab === "coupons" && <CouponsTab say={say} />}
      {tab === "banners" && <BannersTab say={say} />}
      {tab === "wallet" && <WalletTab say={say} onCustomers={() => open("customers")} />}
      {tab === "notifications" && <NotificationsTab say={say} />}

      {form.shop && <StaffSheet kind="shop" person={form.shop.id ? form.shop : undefined} regions={regions} onSend={saveShop} onClose={closeForm} />}
      {form.rep && <StaffSheet kind="rep" person={form.rep.id ? form.rep : undefined} regions={regions} onSend={saveRep} onClose={closeForm} />}
      {form.adding && <AddListing vendors={vendors} shop={form.adding} showDistrict addedBy="Admin" say={say} onClose={closeForm} />}
      {form.listing && <EditListing listing={form.listing} say={say} onClose={closeForm} />}
      {form.colours && (
        <ColorantRatesSheet subtitle={form.colours.shopName} paints={paintsOf(form.colours)} rates={readColorantRates(paintsOf(form.colours)[0]?.colorantRates)} onSave={saveColours} onClose={closeForm} />
      )}
      {notice}
    </AdminShell>
  );
}
