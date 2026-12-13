import type { CSSProperties } from 'react';

import { colors, fonts } from '@/theme/tokens';

/** Insertion slot among a column's cards (the dragged card excluded) for a pointer at clientY. */
export function slotAt(columnEl: HTMLElement, clientY: number, draggingId: string | null): number {
  const cards = [...columnEl.querySelectorAll<HTMLElement>('[data-card-id]')].filter(
    (el) => el.dataset.cardId !== draggingId,
  );
  let slot = 0;
  for (const el of cards) {
    const rect = el.getBoundingClientRect();
    if (clientY > rect.top + rect.height / 2) slot += 1;
  }
  return slot;
}

export const deskDragStyles: Record<string, CSSProperties> = {
  dropLine: {
    height: 3,
    borderRadius: 2,
    background: colors.brand,
    margin: '-5.5px 2px',
    flexShrink: 0,
  },
  divider: { display: 'flex', alignItems: 'center', gap: 8, padding: '2px 4px' },
  dividerLine: { flex: 1, height: 1, background: colors.hairline },
  dividerText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.inkFaint,
  },
};
