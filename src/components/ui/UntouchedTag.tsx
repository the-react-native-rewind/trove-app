import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { colors, fonts, radii } from '@/theme/tokens';
import { Text } from './Text';

/**
 * The not-started "Stale Nd" marker: a cool grey pill with a clock, so it
 * reads apart from the amber in-progress "Quiet Nd" one.
 */
export function UntouchedTag({
  label,
  size = 'small',
}: {
  label: string;
  size?: 'small' | 'regular';
}) {
  const regular = size === 'regular';
  return (
    <View
      style={[styles.tag, regular && styles.tagRegular]}
      accessibilityLabel={`${label}, not started`}
    >
      <Ionicons name="time-outline" size={regular ? 12 : 10} color={colors.untouchedInk} />
      <Text style={[styles.text, regular && styles.textRegular]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.untouchedSurface,
  },
  tagRegular: { paddingHorizontal: 8, paddingVertical: 3, gap: 4 },
  text: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 15, color: colors.untouchedInk },
  textRegular: { fontSize: 13, lineHeight: 17 },
});
