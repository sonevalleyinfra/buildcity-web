import { useEffect, useState } from "react";
import AddProduct from "../../components/listing/AddProduct";
import { changesFrom, formForListing } from "../../components/listing/listingKinds";
import ListingSheet from "../../components/listing/ListingSheet";
import { isOpenOrder, nextStep, SHOP_FILTERS, statusOf } from "../../components/orders/orderList";
import AccountTab from "../../components/staff/AccountTab";
import PartnerShell from "../../components/staff/PartnerShell";
import useNotice from "../../components/ui/useNotice";
import { useAdmin } from "../../context/AdminContext";
import { useAlert } from "../../context/AlertContext";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrderContext";
import { formatOrderNumber } from "../../utils/formatId";
import { statusConfirm } from "../../utils/orderActions";
import { requestOrderNotificationPermission } from "../../utils/orderAlertSound";
import { countLabel } from "../../utils/priceDisplay";
import { initVendorPushNotifications } from "../../utils/pushNotifications";
import useDashboardTab from "./hooks/useDashboardTab";
import useVendorIdentity from "./hooks/useVendorIdentity";
import useVendorOrders from "./hooks/useVendorOrders";
import useVendorProducts from "./hooks/useVendorProducts";
import NewOrderToast from "./sections/NewOrderToast";
import OrdersTab from "./sections/OrdersTab";
import OverviewTab from "./sections/OverviewTab";
import ProductsTab from "./sections/ProductsTab";
import { ORDER_STATUS } from "./ui/format";
import { OrdersIcon, OverviewIcon, PackageIcon, UserIcon } from "./ui/icons";
import { ApprovalBadge } from "./ui/primitives";
import { listingStatus } from "./utils/listingState";
import { listingImage, resolveProductImage } from "./utils/productImage";
import toFix from "./utils/toFix";

const TABS = ["orders", "products", "overview", "profile"];

// What the shop should know before it fills in the form
function formNotices(listing, master) {
  const problem = toFix(listing, master);
  if (problem && problem.kind !== "stock") return problem.texts;
  if (!listing.tmt && !listing.paint && (listing.tins || []).length > 1) return ["Add your price for each tin you sell. Until then customers see one tin only."];
  return [];
}

/** The shop's portal. This file only connects data and screens: the orders and products are kept by the hooks. */
export default function VendorDashboard() {
  const { user, logout } = useAuth();
  const { showAlert, showConfirm } = useAlert();
  const { masterProducts, vendors, products, productsLoading, categories, assignMasterProductToVendor, updateVendorProductListing, saveListingRates, setListingActive, saveColorantRates } = useAdmin();
  const { orders, fetchVendorOrdersPage, updateOrderStatus, ordersSummary } = useOrders();
  const { vendor, shopName, ownerName, vendorPhone, districtName, vendorId, isItemForThisVendor } = useVendorIdentity(user, vendors);

  const [tab, setTab] = useDashboardTab(TABS);
  const [notice, say] = useNotice();
  const [orderFilter, setOrderFilter] = useState("OPEN");
  const [orderSearch, setOrderSearch] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [editing, setEditing] = useState(null); // the listing whose form is open
  const [switchingId, setSwitchingId] = useState(null);

  const showOrders = (filter) => {
    setOrderFilter(filter);
    setOrderSearch("");
    setTab("orders");
  };
  const feed = useVendorOrders({
    vendorId, shopName, isItemForThisVendor, contextOrders: orders, fetchVendorOrdersPage, updateOrderStatus, ordersSummary, showAlert,
    // A tapped notification, or "View order": nothing may filter this order away
    onHighlight: (orderId) => {
      const order = feed.vendorOrders.find((o) => o.id === orderId || o.orderNumber === orderId);
      showOrders(!order || isOpenOrder(order) ? "OPEN" : SHOP_FILTERS.find((f) => f.statuses?.includes(statusOf(order))).key);
    },
  });
  const view = useVendorProducts({ products, masters: masterProducts, vendorId, vendor, user });

  useEffect(() => {
    requestOrderNotificationPermission().catch(() => {});
    if (vendorId) initVendorPushNotifications(vendorId, { phone: user?.phone || vendor.phone || "" }).catch(() => {});
  }, [vendorId, user?.id, user?.phone, vendor.phone]);

  const changeStatus = (order, status) => {
    const step = nextStep(statusOf(order));
    const save = async () => {
      if (await feed.changeStatus(order.id, status)) say(`${formatOrderNumber(order)}: ${step?.status === status ? step.done : ORDER_STATUS[status].label.toLowerCase()}. The customer is told.`);
    };
    const question = statusConfirm(status);
    if (question) showConfirm({ ...question, onConfirm: save });
    else save();
  };

  const addListing = async (master, offer) => {
    await assignMasterProductToVendor({
      masterProductId: master.id, vendorId, vendorName: shopName, regionId: vendor.regionId || user?.vendorInfo?.regionId, regionName: districtName, districtName,
      ...offer, addedBy: `Vendor (${shopName})`,
    });
    say(`${master.name} is sent for review. It goes live once your district team approves it.`);
  };
  const saveListing = async (listing, kind, value) => {
    const changes = changesFrom(kind, value, listing);
    if (Object.keys(changes).length === 0) return setEditing(null);
    const saved = await (kind === "price" ? updateVendorProductListing(listing.id, changes) : saveListingRates(listing.id, changes));
    setEditing(null);
    say(
      saved.approvalStatus !== "APPROVED" ? "Saved. Your district team reviews it before customers see it."
      : saved.isActive === false ? "Saved. Customers will see it once you enable this product."
      : "Saved. Customers now see your changes."
    );
  };

  const saveColours = async (rates) => {
    await saveColorantRates(vendorId, rates);
    say(rates.dark ? "Saved. Customers can choose a colour for your paints." : "Saved. Customers get your paints only in white.");
  };

  // Taking a product off sale needs a second tap; putting it back does not
  const switchListing = async (product, isActive) => {
    setSwitchingId(product.id);
    try {
      await setListingActive(product.id, isActive);
    } catch (err) {
      showAlert({ title: isActive ? "Couldn't enable the product" : "Couldn't disable the product", message: err.message || "Please try again.", type: "warning" });
    } finally {
      setSwitchingId(null);
    }
  };
  const requestSwitch = (product, isActive) => {
    if (isActive) return switchListing(product, true);
    showConfirm({
      title: "Disable this product?", type: "warning", confirmText: "Disable", cancelText: "Keep it live", onConfirm: () => switchListing(product, false),
      message: `Customers won't see or be able to order ${product.name} until you enable it again. Orders you already have are not affected.`,
    });
  };

  const imageFor = (p) => ({ src: listingImage(p, masterProducts), fallback: resolveProductImage(null, p.categoryName, p.name) });
  const { stats } = feed;

  return (
    <PartnerShell
      role="Partner" name={shopName} place={districtName} person={ownerName} tab={tab} onTab={setTab}
      tabs={[
        { key: "orders", label: "Orders", icon: OrdersIcon, count: stats.activeCount },
        { key: "products", label: "Products", icon: PackageIcon, count: view.problems.size, tone: "amber" },
        { key: "overview", label: "Overview", icon: OverviewIcon },
        { key: "profile", label: "Account", icon: UserIcon },
      ]}
      adds={[{ label: "Add product", onClick: () => setIsAdding(true) }]}
    >
      {tab === "orders" && (
        <OrdersTab
          subtitle={`${countLabel(stats.totalCount, "order")} so far, ${stats.activeCount} open`} districtName={districtName} highlightedId={feed.highlightedOrderId} saving={feed.saving} onStatus={changeStatus}
          orders={feed.vendorOrders} summary={ordersSummary} state={feed.state} onRetry={feed.retry} filter={orderFilter} onFilter={setOrderFilter} search={orderSearch} onSearch={setOrderSearch}
          more={{ has: feed.hasMore, loading: feed.loadingMore, load: feed.loadMore }}
        />
      )}
      {tab === "products" && <ProductsTab view={view} loading={productsLoading} imageFor={imageFor} switchingId={switchingId} onSwitch={requestSwitch} onEdit={setEditing} onAdd={() => setIsAdding(true)} onColours={saveColours} />}
      {tab === "overview" && (
        <OverviewTab
          ownerName={ownerName} stats={stats} orders={feed.vendorOrders} products={view.vendorProducts} problems={view.problems} isLoading={feed.state === "loading" || productsLoading}
          onOrders={showOrders} onOrder={(order) => feed.triggerOrderHighlight(order.id)}
          onProducts={(filter) => {
            view.setFilter(filter);
            view.setSearch("");
            setTab("products");
          }}
        />
      )}
      {tab === "profile" && <AccountTab facts={[["Shop", shopName], ["Owner", ownerName], ["Mobile", vendorPhone], ["Email", user?.email], ["District", districtName]]} onLogout={logout} />}

      <NewOrderToast
        order={feed.newOrderAlert} onDismiss={feed.dismissNewOrderAlert}
        onView={() => {
          feed.triggerOrderHighlight(feed.newOrderAlert.id || feed.newOrderAlert.orderNumber);
          feed.dismissNewOrderAlert();
        }}
      />
      {isAdding && (
        <AddProduct
          masters={masterProducts} categories={categories} imageFor={imageFor} onAdd={addListing} onClose={() => setIsAdding(false)}
          isListed={(master) => view.vendorProducts.some((p) => p.masterProductId === master.id || p.name === master.name)}
          action="Send for review" note="Goes live after your district team approves it."
        />
      )}
      {editing && (
        <ListingSheet
          key={editing.id} {...formForListing(editing)} product={editing} listing={editing} image={imageFor(editing)} action="Save changes"
          status={<ApprovalBadge status={listingStatus(editing)} />} notices={formNotices(editing, masterProducts.find((m) => m.id === editing.masterProductId))}
          onSend={(value) => saveListing(editing, formForListing(editing).kind, value)} onClose={() => setEditing(null)}
        />
      )}
      {notice}
    </PartnerShell>
  );
}
