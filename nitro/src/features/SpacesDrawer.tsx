// Ported from src/components/SpacesDrawer.tsx.
//
// Changed: the `navigation` prop (expo-router's drawer) became
// `onClose: () => void`. NitroUI has no drawer navigator, so the home screen
// owns the panel and tells this content how to close it.
//
// Changed: the collapsible rail (wide windows). NitroUI cannot animate a
// width, so the sidebar snaps between the rail and full widths. The labels
// still fade: out before it narrows, in after it widens. The toggle moves
// with the width.
//
// Dropped: the accessibility props. The logo's circles show through each
// other instead of multiplying: NitroUI has no blend modes.

import { AnimationCurve, useSafeAreaInsets, View, type ViewRef } from 'nitro-ui-renderer'
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { useGoals } from '@/data/goals'
import { useProfile } from '@/data/profile'
import { useSpaces } from '@/data/spaces'
import { useTasks } from '@/data/tasks'
import { useTodayList } from '@/data/today'
import { useIsWide } from '@/hooks/useIsWide'
import { normalizeStatus } from '@/lib/board'
import { GOALS_VIEW_ID, isGoalAchieved } from '@/lib/goals'
import { hapticLight } from '@/lib/haptics'
import { localToday, TODAY_VIEW_ID } from '@/lib/today'
import { useNav } from '@/nav/navigation'
import { useSelectedSpace } from '@/providers/SpaceProvider'
import { radii, spacing, spaceAccents } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { afterAnimation } from '@/ui/animation'
import { Avatar } from '@/ui/Avatar'
import { Divider } from '@/ui/Divider'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Text } from '@/ui/Text'

/** Collapsed rail and expanded widths (wide screens only). */
const RAIL_WIDTH = 64
const FULL_WIDTH = 300
// How long the labels take to fade out before the rail narrows, and back in
// after it widens.
const FADE_OUT = 0.12
const FADE_IN = 0.26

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
  const colors = useColors()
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

  const isWide = useIsWide()
  // `collapsed` hides the labels straight away. `narrow` is the width, which
  // follows once they have faded out.
  const [collapsed, setCollapsed] = useState(false)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    if (!collapsed) return
    return afterAnimation(FADE_OUT, () => setNarrow(true))
  }, [collapsed])

  function toggleRail() {
    if (collapsed) {
      setNarrow(false)
      setCollapsed(false)
    } else {
      setCollapsed(true)
    }
  }

  function select(id: string) {
    if (id !== selectedSpaceId) hapticLight()
    setSelectedSpaceId(id)
    onClose()
  }

  const rail = isWide && narrow
  const hidden = isWide && collapsed

  return (
    <View
      // On wide windows this is the permanent sidebar, as wide as the rail or
      // the full list. On phones it fills the drawer panel.
      layout={{
        ...(isWide ? { width: rail ? RAIL_WIDTH : FULL_WIDTH } : { flex: 1 }),
        paddingTop: insets.top + spacing.sm,
        overflow: 'hidden',
      }}
      style={{ background: colors.surface }}
    >
      <View
        layout={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingLeft: 18,
          marginBottom: spacing.md,
          // Room for the rail toggle above the logo.
          marginTop: isWide ? 40 : 0,
        }}
      >
        <LogoMark />
        <RailFade hidden={hidden}>
          <Text font="Fraunces_700Bold" size={26} lineHeight={32} color={colors.brandDeep} numberOfLines={1}>
            Trove
          </Text>
        </RailFade>
      </View>

      <Scroll contentLayout={{ paddingHorizontal: spacing.sm, gap: 2 }}>
        <Row
          active={selectedSpaceId === TODAY_VIEW_ID}
          onPress={() => select(TODAY_VIEW_ID)}
          leading={<Icon name="sunny-outline" size={20} color={colors.brandDeep} />}
          label="My Planner"
          count={todayOpen}
          hidden={hidden}
        />
        <Row
          active={selectedSpaceId === 'all'}
          onPress={() => select('all')}
          leading={<Icon name="albums-outline" size={20} color={colors.brandDeep} />}
          label="My Actions"
          count={mineOpen}
          hidden={hidden}
        />
        {goalsEnabled ? (
          <Row
            active={selectedSpaceId === GOALS_VIEW_ID}
            onPress={() => select(GOALS_VIEW_ID)}
            leading={<Icon name="flag-outline" size={20} color={colors.brandDeep} />}
            label="Goals"
            count={goalsOpen}
            hidden={hidden}
          />
        ) : null}
        <RailFade hidden={hidden} layout={{ marginTop: spacing.lg, marginBottom: spacing.xs, marginLeft: spacing.md }}>
          <Text variant="label" color={colors.inkFaint} numberOfLines={1}>
            Your circles
          </Text>
        </RailFade>

        {spaces.map((space) => (
          <Row
            key={space.id}
            active={selectedSpaceId === space.id}
            onPress={() => select(space.id)}
            leading={<AccentDot color={space.color} size={12} />}
            label={space.name}
            count={space.openCount}
            pinned={space.is_default}
            hidden={hidden}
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
          <RailFade hidden={hidden} layout={restLayout}>
            <Text variant="bodyMedium" color={colors.brand} numberOfLines={1}>
              New circle
            </Text>
          </RailFade>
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
        <RailFade hidden={hidden} layout={restLayout}>
          <Text variant="bodyMedium" color={colors.ink} numberOfLines={1}>
            Account
          </Text>
        </RailFade>
      </Pressable>

      {isWide ? (
        // Drawn last, so it sits over the header.
        <View
          layout={{
            position: 'absolute',
            top: spacing.sm + 2,
            left: rail ? (RAIL_WIDTH - 28) / 2 : FULL_WIDTH - 40,
          }}
        >
          <Pressable
            onPress={toggleRail}
            layout={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
            style={{ cornerRadius: radii.sm }}
          >
            <Icon name={collapsed ? 'chevron-forward' : 'chevron-back'} size={17} color={colors.inkFaint} />
          </Pressable>
        </View>
      ) : null}
    </View>
  )
}

const LOGO_DOTS = [
  { color: spaceAccents.sage, left: 1, top: 3 },
  { color: spaceAccents.honey, left: 11, top: 3 },
  { color: spaceAccents.terracotta, left: 6, top: 11 },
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
  hidden,
}: {
  active: boolean
  onPress: () => void
  leading: ReactNode
  label: string
  count: number
  pinned?: boolean
  /** Fade the label and count out, for the collapsed rail. */
  hidden: boolean
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      layout={rowLayout}
      style={{ background: active ? colors.brandSoft : undefined, cornerRadius: radii.button }}
    >
      <View layout={leadingLayout}>{leading}</View>
      <RailFade hidden={hidden} layout={restLayout}>
        <Text variant="bodyMedium" color={colors.ink} numberOfLines={1} layout={{ flex: 1 }}>
          {label}
        </Text>
        {pinned ? <Icon name="pin" size={13} color={colors.inkFaint} /> : null}
        {count > 0 ? (
          <Text variant="meta" color={colors.inkFaint} align="end" layout={{ minWidth: 18 }}>
            {count}
          </Text>
        ) : null}
      </RailFade>
    </Pressable>
  )
}

const labelShown = { opacity: 1 } as const
const labelHidden = { opacity: 0 } as const

/**
 * A label that fades out while the sidebar is collapsed to the rail and back
 * in when it expands. It keeps its place, so the rows do not move.
 *
 * The view is created in the state it should start in, through a style that
 * never changes, and the fades run natively on it.
 */
function RailFade({
  hidden,
  layout,
  children,
}: {
  hidden: boolean
  layout?: ComponentProps<typeof View>['layout']
  children: ReactNode
}) {
  const ref = useRef<ViewRef | null>(null)
  const [initial] = useState(() => (hidden ? labelHidden : labelShown))
  const shown = useRef(!hidden)

  useEffect(() => {
    const view = ref.current
    if (view === null || shown.current === !hidden) return
    shown.current = !hidden
    view.animate(hidden ? FADE_OUT : FADE_IN, hidden ? AnimationCurve.EaseIn : AnimationCurve.EaseOut, () => {
      view.opacity = hidden ? 0 : 1
    }).startAnimation()
  }, [hidden])

  return (
    <View ref={ref} layout={layout} style={initial}>
      {children}
    </View>
  )
}
