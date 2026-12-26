import { useMemo } from "react";
import { useStorefront } from "../../context/AdminContext";
import { useRegion } from "../../context/RegionContext";
import { findMart } from "../../utils/martMinimum";
import { tmtListings } from "../../utils/martListings";

/** The TMT mart's settings and what it can sell in the chosen district. isOpen = switched on with something to sell. */
export default function useTmtMart() {
  const { marts, products, productsLoading } = useStorefront();
  const { region } = useRegion();
  const mart = findMart(marts, "tmt");
  const listings = useMemo(() => tmtListings(products, region), [products, region]);
  return { mart, listings, region, loading: productsLoading, isOpen: Boolean(mart?.isActive) && listings.length > 0 };
}
