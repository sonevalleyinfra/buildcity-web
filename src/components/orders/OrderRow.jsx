import { Link } from "react-router-dom";
import { ChevronRightIcon } from "../ui/Icons";
import { cldImage } from "../../utils/cloudinary";
import { formatOrderNumber } from "../../utils/formatId";
import { orderStage } from "../../utils/orderProgress";
import { splitColour } from "../../utils/paintCart";
import { rupees } from "../../utils/priceDisplay";
import { cleanProductImage } from "../../utils/productImage";

/** One order in the list: what it is, which shop brings it, where it stands and what it costs */
export default function OrderRow({ order }) {
  const items = order.items || [];
  const [first] = items;
  const shop = first?.vendorName || first?.vendor?.shopName;
  const stage = orderStage(order);
  const { name, colour } = splitColour(first?.productName || first?.name || "Building materials");
  const under = items.length > 1 ? `and ${items.length - 1} more` : colour ? `Colour: ${colour}` : "";
  return (
    <li>
      <Link to={`/orders/${order.id}`} className="group flex gap-3.5 py-4 sm:gap-4">
        <img
          src={cldImage(cleanProductImage(first), 160)} alt="" loading="lazy" decoding="async"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = cleanProductImage(null, first?.categoryName || first?.category, first?.productName || first?.name);
          }}
          className={`h-16 w-16 shrink-0 rounded-xl bg-cement-100 object-cover ${stage.key === "cancelled" ? "opacity-60 grayscale" : ""}`}
        />
        <div className="min-w-0 flex-1 text-[13px] leading-snug text-slate-600 tabular-nums">
          <h3 className="line-clamp-2 break-words text-[15px] font-semibold text-navy-950 group-hover:text-brand-700">
            {name}
          </h3>
          {under && <p className="mt-0.5 break-words">{under}</p>}
          {shop && <p className="mt-0.5 truncate">{shop}</p>}
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-navy-950">
            <span className={`h-2 w-2 shrink-0 rounded-full ${stage.dot}`} aria-hidden="true" />
            {stage.label}
          </p>
          <p className="mt-0.5">{formatOrderNumber(order)}</p>
        </div>
        <div className="flex shrink-0 items-start gap-1 text-navy-950">
          <span className="text-[15px] font-semibold leading-snug tabular-nums">₹{rupees(order.total || order.totalAmount)}</span>
          <ChevronRightIcon className="h-5 w-5 text-slate-500 transition-transform duration-200 group-hover:translate-x-0.5" />
        </div>
      </Link>
    </li>
  );
}
