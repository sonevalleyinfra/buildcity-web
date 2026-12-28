import {
  BadgeCheckIcon,
  GridIcon,
  ImageIcon,
  LayersIcon,
  MapIcon,
  MegaphoneIcon,
  PackageIcon,
  PinIcon,
  ReceiptIcon,
  StoreIcon,
  TagIcon,
  UsersIcon,
  WalletIcon,
} from "../../components/ui/Icons";

/** The admin's menu. The id is also what stands in the address: /admin?tab=orders */
export const ADMIN_NAV = [
  { group: null, items: [{ id: "overview", label: "Overview", icon: GridIcon }] },
  {
    group: "Operations",
    items: [
      { id: "orders", label: "Orders", icon: ReceiptIcon },
      { id: "listings", label: "Listings", icon: BadgeCheckIcon },
    ],
  },
  {
    group: "People",
    items: [
      { id: "customers", label: "Customers", icon: UsersIcon },
      { id: "reps", label: "District reps", icon: PinIcon },
      { id: "vendors", label: "Vendors", icon: StoreIcon },
    ],
  },
  {
    group: "Catalogue",
    items: [
      { id: "products", label: "Master products", icon: PackageIcon },
      { id: "categories", label: "Categories", icon: LayersIcon },
      { id: "regions", label: "Districts", icon: MapIcon },
    ],
  },
  {
    group: "Growth",
    items: [
      { id: "coupons", label: "Coupons", icon: TagIcon },
      { id: "banners", label: "Banners", icon: ImageIcon },
      { id: "wallet", label: "Wallet and rewards", icon: WalletIcon },
      { id: "notifications", label: "Send notifications", icon: MegaphoneIcon },
    ],
  },
];

export const ADMIN_ITEMS = ADMIN_NAV.flatMap((g) => g.items);
export const ADMIN_TABS = ADMIN_ITEMS.map((item) => item.id);
