import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { RefreshControl, Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useCircleGoals } from '@/data/goals';
import { goalProgress, goalResultLabel, isGoalAchieved, type Goal } from '@/lib/goals';
import { hapticLight } from '@/lib/haptics';
import { colors, radii, spacing } from '@/theme/tokens';
import { EmptyState } from './ui/EmptyState';
import { AccentDot } from './ui/Indicators';
import { Text } from './ui/Text';

/**
 * A circle's Goals tab: the short list of results this circle is working
 * towards. Deliberately plain — a goal earns its place by being checkable,
 * not by being decorated. The circle screen owns the header and the plus.
 */
export function GoalsPane({
  spaceId,
  contentContainerStyle,
  onScroll,
}: {
  spaceId: string;
  contentContainerStyle?: object;
  onScroll?: Animated.FlatList<Goal>['props']['onScroll'];
}) {
  const router = useRouter();
  const { data: goals = [], isLoading, isError, refetch, isRefetching } = useCircleGoals(spaceId);

  const empty = isLoading ? null : isError ? (
    <EmptyState
      icon="cloud-offline-outline"
      title="Couldn’t load goals"
      body="Pull to refresh and try again."
    />
  ) : (
    <EmptyState
      icon="flag-outline"
      title="No goals yet"
      body="A goal is a result this circle could prove it reached. Tap the plus to set one."
    />
  );

  return (
    <Animated.FlatList
      data={goals}
      keyExtractor={(item) => item.id}
      onScroll={onScroll}
      scrollEventThrottle={16}
      style={styles.flex}
      contentContainerStyle={[contentContainerStyle, styles.list]}
      ListEmptyComponent={empty}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          tintColor={colors.brand}
        />
      }
      renderItem={({ item }) => (
        <GoalCard
          goal={item}
          onPress={() => {
            hapticLight();
            router.push(`/goal/${item.id}` as never);
          }}
        />
      )}
    />
  );
}

function GoalCard({ goal, onPress }: { goal: Goal; onPress: () => void }) {
  const reached = isGoalAchieved(goal);
  const progress = goalProgress(goal);
  const counted = goal.resultKind === 'number';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={goal.title}
      style={[styles.card, reached && styles.cardReached]}
    >
      <View style={styles.cardHead}>
        <Text
          variant="bodyMedium"
          color={reached ? colors.inkSoft : colors.ink}
          style={[styles.cardTitle, reached && styles.struck]}
          numberOfLines={2}
        >
          {goal.title}
        </Text>
        {reached ? (
          <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
        ) : null}
      </View>

      <Text variant="meta" color={colors.inkSoft} numberOfLines={2}>
        {goalResultLabel(goal)}
      </Text>

      {counted && !reached ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      ) : null}

      {goal.projects.length > 0 ? (
        <View style={styles.projects}>
          {goal.projects.slice(0, 3).map((project) => (
            <View key={project.id} style={styles.projectChip}>
              <AccentDot color={project.color} size={8} />
              <Text variant="meta" color={colors.inkFaint} numberOfLines={1}>
                {project.name}
              </Text>
            </View>
          ))}
          {goal.projects.length > 3 ? (
            <Text variant="meta" color={colors.inkFaint}>
              +{goal.projects.length - 3}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.md },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  cardReached: { backgroundColor: colors.surfaceAlt },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  cardTitle: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  track: { height: 6, borderRadius: 6, backgroundColor: colors.hairline, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 6, backgroundColor: colors.brand },
  projects: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  projectChip: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
});
