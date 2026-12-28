import { Navigate, useParams } from "react-router-dom";
import CategoryMart from "./CategoryMart";
import { TmtMart } from "../lazyPages";
import { findCategoryMart } from "../../utils/categoryMarts";

/** /mart/<slug>: a category's mart, or TMT Mart with its rate board */
export default function Mart() {
  const { slug } = useParams();
  if (slug === "tmt") return <TmtMart />;
  const mart = findCategoryMart(slug);
  return mart ? <CategoryMart key={slug} mart={mart} /> : <Navigate to="/categories" replace />;
}
