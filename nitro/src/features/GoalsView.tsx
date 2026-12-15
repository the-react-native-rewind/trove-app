// Ported from src/components/GoalsView.tsx.
//
// Changed: the drawer is opened through the `onOpenDrawer` prop instead of
// `useNavigation().openDrawer()`, because the home screen owns its drawer.

import { useSafeAreaInsets, View } from 'nitro-ui-renderer'

import { useGoals } from '@/data/goals'
import { useIsWide } from '@/hooks/useIsWide'
import { goalProgress, goalResultLabel, isGoalAchieved, type Goal } from '@/lib/goals'
import { hapticLight } from '@/lib/haptics'
import { useNav } from '@/nav/navigation'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { EmptyState } from '@/ui/EmptyState'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { floatingShadow } from '@/ui/shadows'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'

/**
 * Goals: the short list of results being worked towards. Deliberately plain —
 * a goal earns its place by being checkable, not by being decorated.
 */
export function GoalsView({ onOpenDrawer }: { onOpenDrawer?: () => void }) {
  const colors = useColors()
  const nav = useNav()
  const insets = useSafeAreaInsets()
  const isWide = useIsWide()
  const { data: goals = [], isLoading, isError } = useGoals()

  const open = goals.filter((goal) => !isGoalAchieved(goal))

  return (
    <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
      <View
        layout={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: insets.top + spacing.sm,
          paddingHorizontal: spacing.lg,
          paddingBottom: spacing.md,
        }}
      >
        {!isWide ? (
          <Pressable onPress={() => onOpenDrawer?.()} layout={{ padding: spacing.xs }}>
            <Icon name="menu" size={26} color={colors.ink} />
          </Pressable>
        ) : null}
        <View layout={{ flex: 1, gap: 2 }}>
          <Text variant="screenTitle">Goals</Text>
          <Text variant="meta" color={colors.inkFaint}>
            {goals.length === 0 ? 'What you are working towards' : `${open.length} in play of ${goals.length}`}
          </Text>
        </View>
      </View>

      {isLoading ? (
        <View layout={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Spinner />
        </View>
      ) : isError ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="Couldn’t load your goals"
          body="Check your connection and try again."
        />
      ) : goals.length === 0 ? (
        <EmptyState
          icon="flag-outline"
          title="No goals yet"
          body="A goal is a result you could prove you reached. Tap the plus to set one."
        />
      ) : (
        <Scroll layout={{ flex: 1 }} contentLayout={{ padding: spacing.lg, paddingBottom: 120, gap: spacing.md }}>
          {goals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onPress={() => {
                hapticLight()
                nav.push('Goal', { id: goal.id })
              }}
            />
          ))}
        </Scroll>
      )}

      {/* Last child, so it draws over the list. */}
      <Pressable
        onPress={() => {
          hapticLight()
          nav.push('GoalNew')
        }}
        layout={{
          position: 'absolute',
          right: spacing.lg,
          bottom: insets.bottom + spacing.lg,
          width: 58,
          height: 58,
          alignItems: 'center',
          justifyContent: 'center',
        }}
        style={{ background: colors.brand, cornerRadius: 29, boxShadow: floatingShadow }}
      >
        <Icon name="add" size={30} color={colors.onBrand} />
      </Pressable>
    </View>
  )
}

function GoalCard({ goal, onPress }: { goal: Goal; onPress: () => void }) {
  const colors = useColors()
  const reached = isGoalAchieved(goal)
  const progress = goalProgress(goal)
  const counted = goal.resultKind === 'number'

  return (
    <Pressable
      onPress={onPress}
      layout={{ gap: spacing.sm, padding: spacing.lg }}
      style={{ background: reached ? colors.surfaceAlt : colors.surface, cornerRadius: radii.lg }}
    >
      <View layout={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <Text
          variant="bodyMedium"
          color={reached ? colors.inkSoft : colors.ink}
          strikethrough={reached}
          numberOfLines={2}
          layout={{ flex: 1 }}
        >
          {goal.title}
        </Text>
        {reached ? <Icon name="checkmark-circle" size={20} color={colors.brand} /> : null}
      </View>

      <Text variant="meta" color={colors.inkSoft} numberOfLines={2}>
        {goalResultLabel(goal)}
      </Text>

      {counted && !reached ? (
        <View layout={{ height: 6, overflow: 'hidden' }} style={{ background: colors.hairline, cornerRadius: 6 }}>
          <View
            layout={{ height: 6, width: `${Math.round(progress * 100)}%` }}
            style={{ background: colors.brand, cornerRadius: 6 }}
          />
        </View>
      ) : null}

      {goal.projects.length > 0 ? (
        <View layout={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
          {goal.projects.slice(0, 3).map((project) => (
            <View key={project.id} layout={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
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
  )
}
