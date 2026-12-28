import { useId } from "react";
import { Link } from "react-router-dom";
import SlideSheet from "../ui/SlideSheet";
import TinPicker from "./TinPicker";
import { cleanProductImage } from "../../utils/productImage";
import { cldImage } from "../../utils/cloudinary";

/** Opens from the Select button on a paint card */
export default function TinSheet({ product, open, onClose }) {
  const heading = useId();
  return (
    <SlideSheet open={open} onClose={onClose} labelledBy={heading}>
      <div className="mb-5 flex items-center gap-3 pr-12">
        <img src={cldImage(cleanProductImage(product), 160)} alt="" className="h-16 w-16 shrink-0 rounded-xl object-contain ring-1 ring-slate-200" />
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-500">{product.brand}</p>
          <h2 id={heading} className="line-clamp-2 text-base font-semibold leading-snug text-navy-950">{product.name}</h2>
          <Link to={`/product/${product.id}`} onClick={onClose} className="text-xs font-medium text-brand-700 underline underline-offset-2">See details</Link>
        </div>
      </div>
      <TinPicker product={product} onAdded={onClose} />
    </SlideSheet>
  );
}
