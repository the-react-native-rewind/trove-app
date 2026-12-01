import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme/tokens';
import { Text } from '../ui/Text';

/** The side panel's top bar: optional back arrow, label, save state, open full page, close. */
export function PanelTop({
  label = 'Action',
  onBack,
  onClose,
  onOpenFull,
  saveState,
}: {
  label?: string;
  /** Shown when the task was opened from a project in the same panel. */
  onBack?: () => void;
  onClose: () => void;
  onOpenFull?: () => void;
  saveState?: string | null;
}) {
  return (
    <View style={styles.top}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back to project"
          style={styles.iconBtn}
        >
          <Ionicons name="arrow-back" size={19} color={colors.ink} />
        </Pressable>
      ) : null}
      <Text variant="label" color={colors.inkSoft}>
        {label}
      </Text>
      {saveState ? (
        <Text variant="meta" color={colors.inkFaint}>
          {saveState}
        </Text>
      ) : null}
      <View style={styles.flex} />
      {onOpenFull ? (
        <Pressable
          onPress={onOpenFull}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Open full page"
          style={styles.iconBtn}
        >
          <Ionicons name="open-outline" size={18} color={colors.inkSoft} />
        </Pressable>
      ) : null}
      <Pressable
        onPress={onClose}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={styles.iconBtn}
      >
        <Ionicons name="close" size={20} color={colors.ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairlineSoft,
  },
  iconBtn: { padding: spacing.xs },
});
