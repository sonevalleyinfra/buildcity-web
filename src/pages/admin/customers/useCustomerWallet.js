import { useCallback, useEffect, useState } from "react";
import { authFetch } from "../../../config/authFetch";

const read = async (path) => {
  const res = await authFetch(path);
  if (!res.ok) throw new Error();
  return res.json();
};

/** A customer's passbook and who brought whom to BuildCity: { wallet, network (null until loaded), failed, reload() } */
export default function useCustomerWallet(id) {
  const [data, setData] = useState({ wallet: null, network: null });
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    setFailed(false);
    try {
      const [wallet, network] = await Promise.all([read(`/api/v1/admin/wallet-history/${id}`), read(`/api/v1/admin/referral-network/${id}`)]);
      setData({ wallet, network });
    } catch {
      setFailed(true);
    }
  }, [id]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...data, failed, reload };
}
