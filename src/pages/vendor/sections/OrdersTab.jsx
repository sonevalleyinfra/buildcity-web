import { useMemo } from "react";
import OrderList from "../../../components/orders/OrderList.jsx";
import { SHOP_FILTERS } from "../../../components/orders/orderList";
import useNow from "../../../utils/useNow";
import { customerKey } from "../orderView";
import OrderCard from "./OrderCard";

const isSame = (order, id) => Boolean(id) && [order.id, order.orderNumber].some((own) => own && String(own) === String(id));

/** saving: { orderId, status } while a change is on its way; highlightedId: the order a notice leads to. The rest is for OrderList. */
export default function OrdersTab({ districtName, highlightedId, saving, onStatus, ...list }) {
  const now = useNow();
  const visits = useMemo(() => {
    const counts = {};
    list.orders.forEach((order) => {
      const key = customerKey(order);
      if (key) counts[key] = (counts[key] || 0) + 1;
    });
    return counts;
  }, [list.orders]);

  return (
    <OrderList
      {...list} filters={SHOP_FILTERS} searchHint="Search name, phone, area or order"
      renderOrder={(order) => (
        <OrderCard
          key={order.id} order={order} now={now} districtName={districtName} visits={visits[customerKey(order)]} isHighlighted={isSame(order, highlightedId)}
          savingAs={saving?.orderId === order.id ? saving.status : null} isBusy={Boolean(saving)} onStatus={onStatus}
        />
      )}
    />
  );
}
