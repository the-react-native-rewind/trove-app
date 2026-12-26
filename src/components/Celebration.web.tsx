import confetti from 'canvas-confetti';
import { useEffect } from 'react';

import { registerCelebrate } from '@/lib/celebrate';
import { spaceAccents } from '@/theme/tokens';

const CONFETTI_COLORS = [
  spaceAccents.brand,
  spaceAccents.honey,
  spaceAccents.plum,
  spaceAccents.ochre,
  spaceAccents.terracotta,
  spaceAccents.sage,
];

/**
 * Web celebration. react-native-fast-confetti's Skia renderer is unreliable in
 * the browser, so on web we use canvas-confetti (DOM canvas, no WASM). Native
 * keeps react-native-fast-confetti (see Celebration.tsx). canvas-confetti mounts
 * and cleans up its own canvas, so this component renders nothing.
 */
function fireConfetti() {
  const base = {
    colors: CONFETTI_COLORS,
    disableForReducedMotion: true,
    zIndex: 9999,
    ticks: 80,
    gravity: 1.15,
    scalar: 1.05,
  };
  confetti({ ...base, particleCount: 90, spread: 110, startVelocity: 54, origin: { x: 0.5, y: 0.42 } });
  confetti({ ...base, particleCount: 48, spread: 86, startVelocity: 48, origin: { x: 0.16, y: 0.28 } });
  confetti({ ...base, particleCount: 48, spread: 86, startVelocity: 48, origin: { x: 0.84, y: 0.28 } });
  confetti({ ...base, particleCount: 42, angle: 60, spread: 74, startVelocity: 50, origin: { x: 0, y: 0.72 } });
  confetti({ ...base, particleCount: 42, angle: 120, spread: 74, startVelocity: 50, origin: { x: 1, y: 0.72 } });
}

export function Celebration() {
  useEffect(() => {
    registerCelebrate(fireConfetti);
    return () => registerCelebrate(null);
  }, []);
  return null;
}
