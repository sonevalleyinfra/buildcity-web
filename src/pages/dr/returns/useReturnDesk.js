import { useEffect, useState } from "react";
import { API_BASE_URL } from "../../../config/api";
import { authFetch } from "../../../config/authFetch";
import { useAlert } from "../../../context/AlertContext";
import { inr } from "../../vendor/ui/format";
import { returnLines, returnSums } from "./returnSums";

export const REASONS = ["Unused material left over", "Damaged or defective", "Wrong grade or brand delivered", "Customer didn't want part of it"];
const DELIVERED = ["DELIVERED", "COMPLETED"];
const RETURNS_URL = `${API_BASE_URL}/api/v1/returns`;

/**
 * The return desk of a district rep: finding a delivered order, filling in what came back, saving it, and the returns
 * recorded before. The dashboard holds it, so a half-filled return survives a look at another tab.
 * isOpen: the desk is on screen. onSaved(): a return was recorded.
 */
export default function useReturnDesk({ districtName, isOpen, onSaved }) {
  const { showAlert } = useAlert();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState({ isSearching: false, problem: "", orders: [] });
  const [order, setOrder] = useState(null);
  const [typed, setTyped] = useState({}); // what is in the box of each line
  const [taken, setTaken] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [history, setHistory] = useState({ state: "loading", returns: [] });

  const loadHistory = async () => {
    try {
      const res = await authFetch(RETURNS_URL);
      const returns = res.ok ? await res.json() : null;
      if (!Array.isArray(returns)) throw new Error(`HTTP ${res.status}`);
      setHistory({ state: "ready", returns });
    } catch {
      setHistory((h) => ({ ...h, state: "failed" }));
    }
  };
  useEffect(() => {
    if (isOpen) loadHistory();
  }, [isOpen]);

  const choose = (next) => {
    setOrder(next);
    setTyped({});
    const cashback = next ? Number(next.remainingCashbackToDeduct ?? next.cashbackEarned ?? 0) : 0;
    setTaken({ reason: REASONS[0], cashback: String(cashback), charge: "", chargeFor: "Pick-up charge" });
  };

  const find = async () => {
    const text = query.trim();
    choose(null);
    if (!text) return setFound({ isSearching: false, problem: "Enter the customer's mobile number or the order number.", orders: [] });
    setFound({ isSearching: true, problem: "", orders: [] });
    let problem = "We couldn't search just now. Check your internet connection, then try again.";
    let orders = [];
    try {
      const res = await authFetch(`${RETURNS_URL}/search?q=${encodeURIComponent(text)}`);
      const answer = await res.json();
      if (!res.ok) problem = answer?.error || problem;
      else {
        orders = answer.filter((o) => DELIVERED.includes(String(o.status || "").toUpperCase()));
        problem = orders.length > 0 ? "" : answer.length > 0 ? "This order isn't delivered yet. Only delivered material can come back here." : "No order found in your district for this number.";
      }
    } catch {}
    setFound({ isSearching: false, problem, orders });
    if (orders.length === 1) choose(orders[0]);
  };

  const lines = order ? returnLines(order, typed) : [];
  const sums = order ? returnSums(order, lines, taken) : null;
  const problems = sums && {
    cashback: Number(taken.cashback || 0) > sums.cashbackLeft + 0.001 ? `At most ${inr(sums.cashbackLeft)}, the cashback left on this order.` : "",
    charge: sums.returned > 0 && sums.chargeTaken > sums.beforeCharge + 0.001 ? `At most ${inr(sums.beforeCharge)}, the cash this return is worth.` : "",
  };
  const isReady = Boolean(sums) && sums.returned > 0 && lines.every((l) => !l.problem) && !problems.cashback && !problems.charge;

  const save = async () => {
    setIsSaving(true);
    try {
      const res = await authFetch(RETURNS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          items: lines.filter((l) => l.back > 0).map((l) => ({ itemId: l.item.id, vendorProductId: l.item.vendorProductId, productName: l.name, returnQty: l.back })),
          returnReason: taken.reason,
          districtName,
          customCashbackDeduct: taken.cashback === "" ? undefined : Number(taken.cashback),
          deliveryFeeDeduct: Number(taken.charge || 0),
          deliveryDeductReason: taken.chargeFor.trim() || "Pick-up charge",
        }),
      });
      const answer = await res.json().catch(() => null);
      if (!res.ok) {
        showAlert({ title: "Return not saved", message: answer?.error || "Something went wrong on our side. Nothing you entered is lost. Please try again.", type: "error" });
        return;
      }
      const { netRefundCash = 0, walletToCredit = 0 } = answer.summary || {};
      showAlert({
        title: answer.repeated ? "Already recorded" : "Return recorded",
        message: answer.repeated
          ? `This return was saved the first time, so nothing was added now. Give the customer ${inr(netRefundCash)} only once.`
          : `Give the customer ${inr(netRefundCash)} in cash.${walletToCredit > 0 ? ` ${inr(walletToCredit)} is back in the wallet.` : ""} The shop's stock is updated.`,
        type: answer.repeated ? "warning" : "success",
      });
      choose(null);
      setQuery("");
      setFound({ isSearching: false, problem: "", orders: [] });
      onSaved();
    } catch {
      showAlert({
        title: "Couldn't confirm the return",
        message: "We couldn't reach the server, so this return may not be saved. Check your internet connection, then look at the recorded returns below before you try again.",
        type: "error",
      });
    } finally {
      setIsSaving(false);
      loadHistory();
    }
  };

  return {
    query,
    setQuery: (text) => {
      setQuery(text);
      if (found.problem) setFound({ ...found, problem: "" });
    },
    find, found, choose, order, lines, sums, taken, problems, isReady, isSaving, save, history, loadHistory,
    setUnits: (key, text) => setTyped((t) => ({ ...t, [key]: text })),
    take: (name, value) => setTaken((t) => ({ ...t, [name]: value })),
  };
}
