import ColourDot from "../paint/ColourDot";
import { cldImage } from "../../utils/cloudinary";
import { splitColour } from "../../utils/paintCart";
import { rupees } from "../../utils/priceDisplay";
import { cleanProductImage } from "../../utils/productImage";
import { isTmtItem, itemQtyText } from "../../utils/tmtCart";

/** One line of an order that is about to be placed: what, how much, what it costs. Changes are made in the cart. */
export default function OrderedItem({ item }) {
  const { name, colour } = splitColour(item.name);
  return (
    <li className="flex items-center gap-3.5 py-3">
      <span className="relative h-14 w-14 shrink-0">
        <img
          src={cldImage(cleanProductImage(item), 160)} alt="" loading="lazy" decoding="async"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = cleanProductImage(null, item.categoryName || item.category, item.name);
          }}
          className="h-full w-full rounded-lg bg-cement-100 object-cover"
        />
        <ColourDot hex={item.colorHex} small />
      </span>
      <div className="min-w-0 flex-1 text-[13px] leading-snug text-slate-600 tabular-nums">
        <p className="break-words text-[15px] font-medium text-navy-950">{name}</p>
        {colour && <p className="mt-0.5 break-words">Colour: {colour}</p>}
        <p className="mt-0.5">
          {isTmtItem(item) ? `${itemQtyText(item)} at ₹${rupees(item.price)} / ${item.unit}${item.pct > 0 ? `, ${item.pct}% bulk discount` : ""}` : `Qty: ${itemQtyText(item)}`}
        </p>
      </div>
      <p className="shrink-0 text-[15px] font-semibold text-navy-950 tabular-nums">₹{rupees(Math.round((item.price || 0) * (item.qty || item.quantity || 1) * 100) / 100)}</p>
    </li>
  );
}
