import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import type { BoardColumnKey } from '@/lib/desk';
import { colors, radii, spacing } from '@/theme/tokens';
import { Text } from '../ui/Text';

const COLUMN_HINT: Record<BoardColumnKey, string> = {
  todo: 'Nothing waiting. Add the next thing.',
  in_progress: 'Nothing in progress. Drag a card here when someone starts it.',
  done: 'Nothing finished since Monday yet.',
};

export function ColumnHead({
  label,
  count,
  staleCount,
  onAdd,
}: {
  label: string;
  count: number;
  staleCount?: number;
  onAdd?: () => void;
}) {
  return (
    <View style={styles.head}>
      <Text variant="label" color={colors.inkSoft}>
        {label}
      </Text>
      <Text variant="meta" color={colors.inkFaint}>
        {count}
      </Text>
      {staleCount ? (
        <View style={styles.staleCount}>
          <Ionicons name="hourglass-outline" size={10} color={colors.dueSoonInk} />
          <Text variant="meta" color={colors.dueSoonInk}>
            {staleCount} quiet
          </Text>
        </View>
      ) : null}
      <View style={styles.flex} />
      {onAdd ? (
        <Pressable
          onPress={onAdd}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Add action"
          style={styles.add}
        >
          <Ionicons name="add" size={18} color={colors.brandDeep} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function ColumnEmpty({ column }: { column: BoardColumnKey }) {
  return (
    <View style={styles.empty}>
      <Text variant="meta" color={colors.inkFaint} center>
        {COLUMN_HINT[column]}
      </Text>
    </View>
  );
}

export function CompletedLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={styles.link}>
      <Text variant="meta" color={colors.brandDeep}>
        See everything finished
      </Text>
      <Ionicons name="arrow-forward" size={13} color={colors.brandDeep} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
    minHeight: 30,
  },
  staleCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radii.pill,
    backgroundColor: colors.dueSoonSurface,
  },
  add: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft,
  },
  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.hairline,
    borderRadius: radii.sm + 2,
    padding: spacing.lg,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'center',
    paddingVertical: spacing.sm,
  },
});
