import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { PIConfetti } from 'react-native-fast-confetti';

import { spaceAccents } from '@/theme/tokens';

const CONFETTI_COLORS = [
  spaceAccents.brand,
  spaceAccents.honey,
  spaceAccents.plum,
  spaceAccents.ochre,
  spaceAccents.terracotta,
  spaceAccents.sage,
];

const BURST_ORIGINS = [
  'center',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'center-left',
  'center-right',
] as const;

const BURST_MS = 1350;

/**
 * One-shot full-page confetti burst. Imports Skia (via react-native-fast-confetti),
 * so on web it must only be loaded once CanvasKit is ready — that's why
 * Celebration.web uses canvas-confetti instead of this component.
 */
export default function ConfettiBurst({
  id,
  onEnd,
}: {
  id: number;
  onEnd: (id: number) => void;
}) {
  useEffect(() => {
    const timeout = setTimeout(() => onEnd(id), BURST_MS);
    return () => clearTimeout(timeout);
  }, [id, onEnd]);

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <PIConfetti
        autoplay
        infinite={false}
        fadeOutOnEnd
        gravity={4.4}
        drag={2.2}
        sprayDuration={30}
        colors={CONFETTI_COLORS}
        reduceMotion="system"
        onAnimationEnd={() => onEnd(id)}
        containerStyle={StyleSheet.absoluteFill}
      >
        {BURST_ORIGINS.map((origin) => (
          <PIConfetti.Origin
            key={origin}
            blastPosition={origin}
            count={32}
            initialSpeed={2.4}
            spread={Math.PI * 2}
          >
            <PIConfetti.Flake width={8} height={12} radius={2} />
            <PIConfetti.Flake size={7} radius={3.5} />
          </PIConfetti.Origin>
        ))}
      </PIConfetti>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
  },
});
