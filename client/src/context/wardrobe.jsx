import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

const WardrobeContext = createContext(null);

/** Single source of truth for the signed-in user's items, shared by every page. */
export function WardrobeProvider({ children }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      setItems(await api.get("/clothes"));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const upsert = useCallback((list) => {
    const arr = Array.isArray(list) ? list : [list];
    setItems((prev) => {
      const byId = new Map(prev.map((i) => [i._id, i]));
      const fresh = [];
      for (const it of arr) {
        if (byId.has(it._id)) byId.set(it._id, { ...byId.get(it._id), ...it });
        else fresh.push(it);
      }
      return [...fresh, ...prev.map((i) => byId.get(i._id))];
    });
  }, []);

  const remove = useCallback((id) => setItems((prev) => prev.filter((i) => i._id !== id)), []);

  const byId = useMemo(() => new Map(items.map((i) => [i._id, i])), [items]);
  const value = useMemo(() => ({ items, byId, loading, error, reload, upsert, remove }), [items, byId, loading, error, reload, upsert, remove]);
  return <WardrobeContext.Provider value={value}>{children}</WardrobeContext.Provider>;
}

export function useWardrobe() {
  const ctx = useContext(WardrobeContext);
  if (!ctx) throw new Error("useWardrobe must be used inside WardrobeProvider");
  return ctx;
}
