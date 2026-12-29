import { useStorefront } from "../../context/AdminContext";
import { findMart } from "../../utils/martMinimum";

/** The kg an order of TMT needs from one shop; 0 while TMT Mart is off (docs/rules.md 6.7) */
export default function useTmtMinimum() {
  const { marts } = useStorefront();
  const mart = findMart(marts, "tmt");
  return mart?.isActive ? mart.minQty : 0;
}
