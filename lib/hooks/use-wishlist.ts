"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const STORAGE_KEY = "clover:wishlist";

function readStoredIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * Shared, localStorage-backed wishlist for the demo opportunities.
 * Server listings are not stored here — this is only for the mock cards.
 */
export function useWishlist() {
  const [ids, setIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const idsRef = useRef<string[]>([]);

  useEffect(() => {
    const stored = readStoredIds();
    idsRef.current = stored;
    setIds(stored);
    setHydrated(true);

    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY) {
        const next = readStoredIds();
        idsRef.current = next;
        setIds(next);
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = useCallback((change: (previous: string[]) => string[]) => {
    const next = change(idsRef.current);
    idsRef.current = next;
    setIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Private browsing / storage disabled — keep the in-memory state only.
    }
  }, []);

  const toggle = useCallback(
    (id: string) => {
      update((previous) =>
        previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]
      );
    },
    [update]
  );

  const remove = useCallback(
    (id: string) => {
      update((previous) => previous.filter((item) => item !== id));
    },
    [update]
  );

  return {
    ids,
    hydrated,
    isSaved: (id: string) => ids.includes(id),
    toggle,
    remove,
  };
}
