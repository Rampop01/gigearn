"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
  Keep a form's state in this browser while it's being filled in, so a refresh or a closed tab
  doesn't lose it. Nothing is sent anywhere. restore() is called once, after the page has loaded,
  with what was saved (if it's younger than maxAgeDays); clear() forgets it, e.g. after submitting.
  Pass key null to turn saving off.
*/
export function useSaved<T>(key: string | null, value: T, restore: (saved: T) => void, maxAgeDays = 7) {
  const [restored, setRestored] = useState(false);
  const ready = useRef(false);
  const restoreRef = useRef(restore);
  useEffect(() => {
    restoreRef.current = restore;
  });

  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(key);
        const saved = raw ? (JSON.parse(raw) as { v: T; at: number }) : null;
        if (saved && Date.now() - saved.at < maxAgeDays * 86_400_000) {
          restoreRef.current(saved.v);
          setRestored(true);
        } else if (raw) localStorage.removeItem(key);
      } catch {
        localStorage.removeItem(key);
      }
      ready.current = true;
    }, 0);
    return () => clearTimeout(t);
  }, [key, maxAgeDays]);

  const json = JSON.stringify(value);
  // the untouched form isn't worth keeping (and "start over" puts it back to this)
  const blank = useRef(json);
  useEffect(() => {
    if (!key || !ready.current) return;
    try {
      if (json === blank.current) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify({ v: JSON.parse(json), at: Date.now() }));
    } catch {
      // storage full or blocked: the form still works, it just won't survive a refresh
    }
  }, [key, json]);

  const clear = useCallback(() => {
    if (key) localStorage.removeItem(key);
    setRestored(false);
  }, [key]);

  return { restored, clear };
}
