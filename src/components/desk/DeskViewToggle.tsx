import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { DESK_VIEWS, type DeskView } from '@/lib/desk';
import { hapticLight } from '@/lib/haptics';
import { colors, radii, spacing } from '@/theme/tokens';
import { Text } from '../ui/Text';

const ICONS: Record<DeskView, keyof typeof Ionicons.glyphMap> = {
  board: 'grid-outline',
  list: 'list-outline',
  people: 'people-outline',
};

/** Board, List or People. Only shown on wide screens. */
export function DeskViewToggle({
  value,
  onChange,
  views = DESK_VIEWS,
}: {
  value: DeskView;
  onChange: (next: DeskView) => void;
  views?: readonly { key: DeskView; label: string }[];
}) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {views.map(({ key, label }) => {
        const active = key === value;
        return (
          <Pressable
            key={key}
            onPress={() => {
              if (active) return;
              hapticLight();
              onChange(key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${label} view`}
            style={[styles.seg, active && styles.segActive]}
          >
            <Ionicons name={ICONS[key]} size={15} color={active ? colors.onBrand : colors.inkSoft} />
            <Text variant="meta" color={active ? colors.onBrand : colors.inkSoft}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 3,
    gap: 2,
  },
  seg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
  },
  segActive: { backgroundColor: colors.brand },
});
