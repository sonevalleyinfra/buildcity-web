// The pages of the shop a banner can lead to, by name, so nobody has to know their addresses
import { MARTS, TMT_SHOP_PATH } from "../../config/marts.js";
import { CATEGORY_MARTS } from "../../utils/categoryMarts.js";

export const bannerPages = (services) => [
  {
    label: "Materials",
    pages: [
      { path: "/categories", name: "All products" },
      ...CATEGORY_MARTS.map(({ slug, name }) => ({ path: `/mart/${slug}`, name })),
      { path: TMT_SHOP_PATH, name: MARTS.tmt.name },
      { path: "/rates", name: "Aaj ka rate" },
      { path: "/calculator", name: "Home price calculator" },
    ],
  },
  { label: "Services", pages: [{ path: "/services", name: "All services" }, ...services.map(({ id, name }) => ({ path: `/services/${id}`, name }))] },
];

/** The name of the page an address leads to, or the address itself */
export const pageName = (path, services) => bannerPages(services).flatMap((group) => group.pages).find((page) => page.path === path)?.name || path;

export const bannerProblems = ({ imageUrl, page, other }) => ({
  imageUrl: /^https:\/\/\S+\.\S+$/.test(imageUrl.trim()) ? "" : "Enter the picture's web address. It starts with https://",
  other: page !== "other" || /^(\/(?!\/)|https:\/\/)\S*$/.test(other.trim()) ? "" : "Enter an address that starts with / or https://",
});
