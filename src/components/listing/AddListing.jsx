import { useState } from "react";
import { useAdmin } from "../../context/AdminContext";
import { Field } from "../../pages/vendor/ui/primitives";
import { shopStatus } from "../staff/staffCheck";
import AddProduct from "./AddProduct";
import { productPicture } from "./productPicture";

/**
 * Adding products for a shop, by the district rep or the admin: the shop is picked once, then as many products as it sells.
 * vendors: the shops to choose from. shop: the one to start with. addedBy: who did it, for the record. say(text): what was done.
 */
export default function AddListing({ vendors, shop: startShop, showDistrict, addedBy, say, onClose }) {
  const { masterProducts, categories, products, assignMasterProductToVendor } = useAdmin();
  const shops = vendors.filter((v) => shopStatus(v) !== "SUSPENDED");
  const [shopId, setShopId] = useState(startShop?.id || "");
  const shop = shops.find((s) => s.id === shopId) || (shops.length === 1 ? shops[0] : null);

  const add = async (master, offer) => {
    await assignMasterProductToVendor({
      masterProductId: master.id, vendorId: shop.id, vendorName: shop.shopName,
      regionId: shop.regionId, regionName: shop.regionName, districtName: shop.regionName, ...offer, addedBy,
    });
    say(`${master.name} is on sale at ${shop.shopName}.`);
  };
  return (
    <AddProduct
      masters={masterProducts} categories={categories} imageFor={productPicture} blocked={!shop} onAdd={add} onClose={onClose}
      isListed={(master) => products.some((p) => p.vendorId === shop?.id && p.masterProductId === master.id)}
      action="Put on sale" note={shop && `Customers can buy it from ${shop.shopName} straight away.`}
    >
      <Field label="For which shop?" value={shop?.id || ""} onChange={(e) => setShopId(e.target.value)}>
        <option value="">Choose the shop</option>
        {shops.map((s) => <option key={s.id} value={s.id}>{s.shopName}{showDistrict && s.regionName ? `, ${s.regionName}` : ""}</option>)}
      </Field>
    </AddProduct>
  );
}
