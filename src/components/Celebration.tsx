import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import ConfettiBurst from '@/components/ConfettiBurst';
import { registerCelebrate } from '@/lib/celebrate';

/**
 * Native celebration overlay. Skia is linked into the binary, so we render the
 * confetti component directly. Web uses canvas-confetti in Celebration.web.
 */
export function Celebration() {
  const nextId = useRef(0);
  const [bursts, setBursts] = useState<number[]>([]);

  const removeBurst = useCallback((id: number) => {
    setBursts((current) => current.filter((burst) => burst !== id));
  }, []);

  useEffect(() => {
    registerCelebrate(() => {
      nextId.current += 1;
      const id = nextId.current;
      setBursts((current) => [...current, id]);
    });
    return () => registerCelebrate(null);
  }, []);

  if (bursts.length === 0) return null;
  return (
    <View pointerEvents="none" style={styles.host}>
      {bursts.map((id) => (
        <ConfettiBurst key={id} id={id} onEnd={removeBurst} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
  },
});
