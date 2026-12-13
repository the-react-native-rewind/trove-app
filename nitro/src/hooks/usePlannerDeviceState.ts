import { storage as AsyncStorage } from '@/platform/storage';
import { useCallback, useEffect, useState } from 'react';

import { foldStorageKey, type FoldOverride } from '@/lib/planner';
import type { PlannerSection } from '@/lib/today';

/**
 * Viewing preferences kept on this device only. Folding is how you look at a
 * day, so syncing it would add writes for no value.
 */
export function useFoldOverrides(userId: string | null, day: string) {
  const [overrides, setOverrides] = useState<{ day: string; morning: FoldOverride; evening: FoldOverride }>({
    day,
    morning: null,
    evening: null,
  });

  useEffect(() => {
    let alive = true;
    if (!userId) return;
    void Promise.all([
      AsyncStorage.getItem(foldStorageKey(userId, day, 'morning')),
      AsyncStorage.getItem(foldStorageKey(userId, day, 'evening')),
    ])
      .then(([morning, evening]) => {
        if (!alive) return;
        const read = (value: string | null): FoldOverride => (value === 'open' || value === 'folded' ? value : null);
        setOverrides({ day, morning: read(morning), evening: read(evening) });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [userId, day]);

  const setOverride = useCallback(
    (section: PlannerSection, value: 'open' | 'folded') => {
      setOverrides((current) => ({ ...(current.day === day ? current : { day, morning: null, evening: null }), [section]: value }));
      if (userId) void AsyncStorage.setItem(foldStorageKey(userId, day, section), value).catch(() => undefined);
    },
    [userId, day],
  );

  const current = overrides.day === day ? overrides : { day, morning: null, evening: null };
  return { overrides: { morning: current.morning, evening: current.evening }, setOverride };
}

/** A yes/no flag on this device, e.g. a ghost row dismissed or a review done. */
export function useDeviceFlag(key: string | null) {
  // Held with its key, so a new key reads as unknown until it loads.
  const [stored, setStored] = useState<{ key: string; value: boolean } | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    void AsyncStorage.getItem(key)
      .then((item) => {
        if (alive) setStored({ key, value: item === '1' });
      })
      .catch(() => {
        if (alive) setStored({ key, value: false });
      });
    return () => {
      alive = false;
    };
  }, [key]);
  const set = useCallback(() => {
    if (!key) return;
    setStored({ key, value: true });
    void AsyncStorage.setItem(key, '1').catch(() => undefined);
  }, [key]);
  const value = key && stored?.key === key ? stored.value : null;
  return [value, set] as const;
}
