import { useCallback, useEffect, useRef, useState } from "react";
import { authFetch } from "../../../config/authFetch";

const PAGE = 50;
const TYPING_MS = 300;

const loadPage = async (search, cursor) => {
  const params = new URLSearchParams({ role: "CUSTOMER", limit: PAGE, ...(search && { search }), ...(cursor && { cursor }) });
  const res = await authFetch(`/api/v1/users?${params}`);
  if (!res.ok) throw new Error();
  const { users, nextCursor } = await res.json();
  return { list: users, nextCursor };
};

/**
 * The customers, newest first, or all of them that match what was typed: the server searches, so it finds those that
 * are not on screen yet. { customers (null until loaded), state: "loading" | "ready" | "failed", hasMore, loadingMore,
 * loadMore(), reload(), change(id, fields), drop(id) }
 */
export default function useCustomers(typed) {
  const search = typed.trim();
  const [page, setPage] = useState({ list: null, nextCursor: null });
  const [state, setState] = useState("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const asked = useRef(0); // only the answer to the last question counts

  const load = useCallback(async () => {
    const question = ++asked.current;
    setState("loading");
    try {
      const first = await loadPage(search);
      if (question !== asked.current) return;
      setPage(first);
      setState("ready");
    } catch {
      if (question === asked.current) setState("failed");
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(load, search ? TYPING_MS : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  const loadMore = async () => {
    const question = asked.current;
    setLoadingMore(true);
    try {
      const next = await loadPage(search, page.nextCursor);
      if (question === asked.current) setPage((p) => ({ list: [...p.list, ...next.list.filter((c) => !p.list.some((k) => k.id === c.id))], nextCursor: next.nextCursor }));
    } finally {
      setLoadingMore(false);
    }
  };
  const changeList = (update) => setPage((p) => ({ ...p, list: update(p.list || []) }));
  return {
    customers: page.list, state, hasMore: Boolean(page.nextCursor), loadingMore, loadMore, reload: load,
    change: (id, fields) => changeList((list) => list.map((c) => (c.id === id ? { ...c, ...fields } : c))),
    drop: (id) => changeList((list) => list.filter((c) => c.id !== id)),
  };
}
