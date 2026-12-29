import { useEffect, useRef, useState } from 'react';

/**
 * Screen Wake Lock API hook — megakadályozza, hogy játék közben lezárjon a mobil képernyője.
 * Nem támogatott böngészőkben hiba nélkül visszaesik (graceful fallback).
 */
export function useWakeLock(enabled) {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [active, setActive] = useState(false);
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!supported || !enabled) {
      if (sentinelRef.current) {
        sentinelRef.current.release().catch(() => {});
        sentinelRef.current = null;
      }
      setActive(false);
      return;
    }

    let cancelled = false;

    async function requestLock() {
      try {
        if (document.visibilityState !== 'visible') return;
        const sentinel = await navigator.wakeLock.request('screen');
        if (cancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setActive(true);
        sentinel.addEventListener('release', () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
            setActive(false);
          }
        });
      } catch {
        setActive(false);
      }
    }

    requestLock();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !sentinelRef.current) {
        requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinelRef.current) {
        sentinelRef.current.release().catch(() => {});
        sentinelRef.current = null;
      }
      setActive(false);
    };
  }, [enabled, supported]);

  return { supported, active };
}
