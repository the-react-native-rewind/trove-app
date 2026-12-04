import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { hapticMedium } from '@/lib/haptics';

type SelectionContextValue = {
  active: boolean;
  selectedIds: ReadonlySet<string>;
  count: number;
  isSelected: (id: string) => boolean;
  enter: (id: string) => void;
  toggle: (id: string) => void;
  selectAll: (ids: readonly string[]) => void;
  exit: () => void;
};

const emptySelection = new Set<string>();

const inactive: SelectionContextValue = {
  active: false,
  selectedIds: emptySelection,
  count: 0,
  isSelected: () => false,
  enter: () => {},
  toggle: () => {},
  selectAll: () => {},
  exit: () => {},
};

const SelectionContext = createContext<SelectionContextValue>(inactive);

export function SelectionProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(emptySelection);

  const exit = useCallback(() => {
    setActive(false);
    setSelectedIds(emptySelection);
  }, []);

  const enter = useCallback((id: string) => {
    setActive(true);
    setSelectedIds(new Set([id]));
    hapticMedium();
  }, []);

  const toggle = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback((ids: readonly string[]) => {
    if (ids.length === 0) return;
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const id of ids) next.add(id);
      return next;
    });
  }, []);

  const isSelected = useCallback((id: string) => selectedIds.has(id), [selectedIds]);

  // Android's Back button leaves selection mode through the screen's
  // `onAndroidBackPress` option, set where the selection chrome is rendered.

  const value = useMemo<SelectionContextValue>(
    () => ({
      active,
      selectedIds,
      count: selectedIds.size,
      isSelected,
      enter,
      toggle,
      selectAll,
      exit,
    }),
    [active, selectedIds, isSelected, enter, toggle, selectAll, exit],
  );

  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

export function useSelection(): SelectionContextValue {
  return useContext(SelectionContext);
}
