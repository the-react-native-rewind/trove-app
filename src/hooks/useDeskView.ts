import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { type DeskView, parseDeskView } from '@/lib/desk';

const KEY = 'trove.deskView';

// Kept in memory too, so switching circles does not flash the board first.
let remembered: DeskView | null = null;

/** Board, List or People on wide screens. Remembered across circles and launches. */
export function useDeskView(): [DeskView, (next: DeskView) => void] {
  const [view, setView] = useState<DeskView>(remembered ?? 'board');

  useEffect(() => {
    if (remembered) return;
    let alive = true;
    AsyncStorage.getItem(KEY)
      .then((stored) => {
        remembered = parseDeskView(stored);
        if (alive) setView(remembered);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  function choose(next: DeskView) {
    remembered = next;
    setView(next);
    AsyncStorage.setItem(KEY, next).catch(() => {});
  }

  return [view, choose];
}
