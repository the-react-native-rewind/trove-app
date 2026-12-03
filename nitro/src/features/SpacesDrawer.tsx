// Ported from src/components/SpacesDrawer.tsx.
//
// Changed: the `navigation` prop (expo-router's drawer) became
// `onClose: () => void`. NitroUI has no drawer navigator, so the home screen
// owns the panel and tells this content how to close it.
//
// Dropped: the collapsible rail and its animated width, fades and toggle
// (wide screens only), and the accessibility props. The logo's circles show
// through each other instead of multiplying: NitroUI has no blend modes.

import { useSafeAreaInsets, View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { useGoals } from '@/data/goals'
import { useProfile } from '@/data/profile'
import { useSpaces } from '@/data/spaces'
import { useTasks } from '@/data/tasks'
import { useTodayList } from '@/data/today'
import { normalizeStatus } from '@/lib/board'
import { GOALS_VIEW_ID, isGoalAchieved } from '@/lib/goals'
import { hapticLight } from '@/lib/haptics'
import { localToday, TODAY_VIEW_ID } from '@/lib/today'
import { useNav } from '@/nav/navigation'
import { useSelectedSpace } from '@/providers/SpaceProvider'
import { colors, radii, spacing } from '@/theme/tokens'
import { Avatar } from '@/ui/Avatar'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'

const rowLayout = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.md,
  paddingVertical: spacing.md,
  paddingHorizontal: spacing.md,
} as const

const leadingLayout = { width: 24, alignItems: 'center' } as const
const restLayout = { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm } as const

export function SpacesDrawer({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets()
  const nav = useNav()
  const { selectedSpaceId, setSelectedSpaceId } = useSelectedSpace()
  const { data: profile } = useProfile()
  const { data: spaces = [] } = useSpaces()
  const { data: mineTasks = [] } = useTasks('all')
  const { data: todayLines = [] } = useTodayList(localToday())
  // Beta: the row and its query stay off until it is switched on in Account.
  const goalsEnabled = profile?.goals_enabled === true
  const { data: goals = [] } = useGoals(goalsEnabled)

  const todayOpen = todayLines.filter((line) => line.checkedAt === null).length
  const mineOpen = mineTasks.filter((task) => normalizeStatus(task.status) !== 'done').length
  const goalsOpen = goals.filter((goal) => !isGoalAchieved(goal)).length

  function select(id: string) {
    if (id !== selectedSpaceId) hapticLight()
    setSelectedSpaceId(id)
    onClose()
  }

  return (
    <View layout={{ flex: 1, paddingTop: insets.top + spacing.sm, overflow: 'hidden' }} style={{ background: colors.surface }}>
      <View
        layout={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingLeft: 18,
          marginBottom: spacing.md,
        }}
      >
        <LogoMark />
        <Text font="Fraunces_700Bold" size={26} lineHeight={32} color={colors.brandDeep} numberOfLines={1}>
          Trove
        </Text>
      </View>

      <Scroll contentLayout={{ paddingHorizontal: spacing.sm, gap: 2 }}>
        <Row
          active={selectedSpaceId === TODAY_VIEW_ID}
          onPress={() => select(TODAY_VIEW_ID)}
          leading={<Icon name="sunny-outline" size={20} color={colors.brandDeep} />}
          label="My Planner"
          count={todayOpen}
        />
        <Row
          active={selectedSpaceId === 'all'}
          onPress={() => select('all')}
          leading={<Icon name="albums-outline" size={20} color={colors.brandDeep} />}
          label="My Actions"
          count={mineOpen}
        />
        {goalsEnabled ? (
          <Row
            active={selectedSpaceId === GOALS_VIEW_ID}
            onPress={() => select(GOALS_VIEW_ID)}
            leading={<Icon name="flag-outline" size={20} color={colors.brandDeep} />}
            label="Goals"
            count={goalsOpen}
          />
        ) : null}
        <Text
          variant="label"
          color={colors.inkFaint}
          numberOfLines={1}
          layout={{ marginTop: spacing.lg, marginBottom: spacing.xs, marginLeft: spacing.md }}
        >
          Your circles
        </Text>

        {spaces.map((space) => (
          <Row
            key={space.id}
            active={selectedSpaceId === space.id}
            onPress={() => select(space.id)}
            leading={<AccentDot color={space.color} size={12} />}
            label={space.name}
            count={space.openCount}
            pinned={space.is_default}
          />
        ))}

        <Pressable
          layout={rowLayout}
          onPress={() => {
            onClose()
            nav.push('SpaceNew')
          }}
        >
          <View layout={leadingLayout}>
            <Icon name="add" size={20} color={colors.brand} />
          </View>
          <View layout={restLayout}>
            <Text variant="bodyMedium" color={colors.brand} numberOfLines={1}>
              New circle
            </Text>
          </View>
        </Pressable>
      </Scroll>

      <Divider />
      <Pressable
        layout={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: insets.bottom + spacing.md,
          paddingHorizontal: spacing.md + spacing.sm,
        }}
        onPress={() => {
          onClose()
          nav.push('Account')
        }}
      >
        <View layout={leadingLayout}>
          <Avatar name={profile?.display_name} uri={profile?.avatar_url} size={24} />
        </View>
        <View layout={restLayout}>
          <Text variant="bodyMedium" color={colors.ink} numberOfLines={1}>
            Account
          </Text>
        </View>
      </Pressable>
    </View>
  )
}

const LOGO_DOTS = [
  { color: '#5F7050', left: 1, top: 3 },
  { color: '#D29A40', left: 11, top: 3 },
  { color: '#C16E43', left: 6, top: 11 },
]

/** The overlap mark drawn in code (three overlapping circles), so the
 * sidebar has no dependency on generated image assets. */
function LogoMark() {
  return (
    <View layout={{ width: 28, height: 28 }}>
      {LOGO_DOTS.map((dot) => (
        <View
          key={dot.color}
          layout={{ position: 'absolute', width: 16, height: 16, left: dot.left, top: dot.top }}
          style={{ background: dot.color, cornerRadius: 8, opacity: 0.82 }}
        />
      ))}
    </View>
  )
}

function Row({
  active,
  onPress,
  leading,
  label,
  count,
  pinned,
}: {
  active: boolean
  onPress: () => void
  leading: ReactNode
  label: string
  count: number
  pinned?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      layout={rowLayout}
      style={{ background: active ? colors.brandSoft : undefined, cornerRadius: radii.button }}
    >
      <View layout={leadingLayout}>{leading}</View>
      <View layout={restLayout}>
        <Text variant="bodyMedium" color={colors.ink} numberOfLines={1} layout={{ flex: 1 }}>
          {label}
        </Text>
        {pinned ? <Icon name="pin" size={13} color={colors.inkFaint} /> : null}
        {count > 0 ? (
          <Text variant="meta" color={colors.inkFaint} align="end" layout={{ minWidth: 18 }}>
            {count}
          </Text>
        ) : null}
      </View>
    </Pressable>
  )
}
