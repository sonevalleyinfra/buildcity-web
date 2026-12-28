import { useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import { useOrders } from "../../context/OrderContext";

const lastTen = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);
const same = (a, b) => Boolean(a && b) && String(a).toLowerCase() === String(b).toLowerCase();

/** The orders this person placed as a customer. A shop or a rep has other people's orders in the same place. */
export default function useMyOrders() {
  const { orders } = useOrders();
  const { user } = useAuth();
  const id = user?.id;
  const phone = lastTen(user?.phone);
  return useMemo(() => {
    if (!id && !phone) return orders || [];
    return (orders || []).filter(
      (o) => same(id, o.userId || o.customerId || o.customer?.id) || (phone && phone === lastTen(o.userPhone || o.phone || o.customerPhone || o.customer?.phone || o.address?.phone))
    );
  }, [orders, id, phone]);
}
