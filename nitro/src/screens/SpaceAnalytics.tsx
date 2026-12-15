// Ported from src/app/space/[id]/analytics.tsx.
//
// Each block fades in and rises, one after the other, through the kit's
// FadeIn with the Expo screen's delays and durations.
//
// Dropped: the letter spacing on the "Completed" kicker.

import { View } from 'nitro-ui-renderer'
import type { ReactNode } from 'react'

import { useRoster } from '@/data/members'
import { usePro } from '@/data/pro'
import { useSpaces } from '@/data/spaces'
import { useTasks } from '@/data/tasks'
import { ProPreview } from '@/features/ProPreview'
import { useParams } from '@/nav/navigation'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Avatar } from '@/ui/Avatar'
import { EmptyState } from '@/ui/EmptyState'
import { FADE_IN_DOWN, FadeIn } from '@/ui/FadeIn'
import { Spinner } from '@/ui/Spinner'
import { StackScreen } from '@/ui/StackScreen'
import { Text } from '@/ui/Text'

function pct(value: number): string {
  return `${Math.round(value * 100)}%`
}

export function SpaceAnalytics() {
  const colors = useColors()
  const { id: spaceId } = useParams<'SpaceAnalytics'>()
  const { data: spaces = [] } = useSpaces()
  const { data: tasks = [], isLoading, isError } = useTasks(spaceId ?? '')
  const { data: roster = [] } = useRoster(spaceId ?? '')
  // Gates on the viewer for now. Owner-based (the circle's owner being Pro
  // unlocks it for every member) is the intended model — a follow-up.
  const { isPro, isLoading: proLoading } = usePro()
  const space = spaces.find((s) => s.id === spaceId)

  const total = tasks.length
  const done = tasks.filter((task) => task.status === 'done').length
  const open = total - done
  const rate = total > 0 ? done / total : 0

  const byMember = roster
    .map((member) => {
      const assigned = tasks.filter((task) => task.assignees.some((person) => person.id === member.user_id))
      return {
        key: member.user_id,
        name: member.profile?.display_name ?? 'Member',
        avatar: member.profile?.avatar_url ?? null,
        isAgent: member.is_agent,
        done: assigned.filter((task) => task.status === 'done').length,
        total: assigned.length,
      }
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.done - a.done || b.total - a.total)

  if (!proLoading && !isPro) {
    return (
      <ProPreview
        title="See how your circle’s doing"
        body="Who’s finished what, how much is open, and how the circle’s moving. It’s part of Trove Pro."
        screenTitle="Analytics"
      />
    )
  }

  return (
    <StackScreen title={space ? `${space.name} analytics` : 'Analytics'}>
      {isLoading ? (
        <View layout={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <Spinner />
        </View>
      ) : isError ? (
        <EmptyState icon="cloud-offline-outline" title="Couldn’t load analytics" body="Go back and try again." />
      ) : total === 0 ? (
        <EmptyState
          icon="stats-chart-outline"
          title="Nothing to chart yet"
          body="Add a few actions to this circle and its breakdown shows up here."
        />
      ) : (
        <>
          <FadeIn duration={360} offsetY={FADE_IN_DOWN}>
            <View
              layout={{
                paddingVertical: spacing.xl,
                paddingHorizontal: spacing.lg,
                alignItems: 'center',
                gap: spacing.xs,
              }}
              style={{ background: colors.surfaceAlt, cornerRadius: radii.lg }}
            >
              <Text variant="meta" color={colors.inkSoft} uppercase>
                Completed
              </Text>
              <Text font="Fraunces_600SemiBold" size={64} lineHeight={72} color={colors.brand}>
                {pct(rate)}
              </Text>
              <View layout={{ alignSelf: 'stretch', marginTop: spacing.sm, marginBottom: spacing.sm }}>
                <Bar fraction={rate} />
              </View>
              <Text variant="body" color={colors.inkSoft} center>
                {done} of {total} actions in this circle are done.
              </Text>
            </View>
          </FadeIn>

          <FadeIn delay={100} duration={360} offsetY={FADE_IN_DOWN}>
            <View layout={{ flexDirection: 'row', gap: spacing.sm }}>
              <Tile value={`${open}`} label="open" />
              <Tile value={`${done}`} label="done" />
              <Tile value={`${roster.length}`} label={roster.length === 1 ? 'member' : 'members'} />
            </View>
          </FadeIn>

          {byMember.length > 0 ? (
            <Section title="By member" hint="Actions done, out of what they’re assigned" delay={180}>
              {byMember.map((row, i) => (
                <FadeIn
                  key={row.key}
                  delay={220 + i * 60}
                  duration={340}
                  offsetY={FADE_IN_DOWN}
                  layout={{ gap: spacing.xs }}
                >
                  <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Avatar name={row.name} uri={row.avatar} size={24} />
                    <Text variant="body" color={colors.ink} numberOfLines={1} layout={{ flex: 1 }}>
                      {row.name}
                      {row.isAgent ? ' · Agent' : ''}
                    </Text>
                    <Text variant="meta" color={colors.inkSoft}>
                      {row.done}/{row.total}
                    </Text>
                  </View>
                  <Bar fraction={row.total ? row.done / row.total : 0} />
                </FadeIn>
              ))}
            </Section>
          ) : null}
        </>
      )}
    </StackScreen>
  )
}

/** A horizontal bar filled to `fraction` of its width. */
function Bar({ fraction }: { fraction: number }) {
  const colors = useColors()
  return (
    <View
      layout={{ height: 8, overflow: 'hidden', alignSelf: 'stretch' }}
      style={{ background: colors.hairline, cornerRadius: 8 }}
    >
      <View
        layout={{ height: 8, width: `${Math.round(fraction * 100)}%` }}
        style={{ background: colors.brand, cornerRadius: 8 }}
      />
    </View>
  )
}

function Tile({ value, label }: { value: string; label: string }) {
  const colors = useColors()
  return (
    <View
      layout={{ flex: 1, paddingVertical: spacing.md, paddingHorizontal: spacing.md, gap: 2 }}
      style={{ background: colors.surfaceAlt, cornerRadius: radii.lg }}
    >
      <Text variant="sectionHeading" color={colors.ink}>
        {value}
      </Text>
      <Text variant="meta" color={colors.inkSoft}>
        {label}
      </Text>
    </View>
  )
}

function Section({
  title,
  hint,
  delay,
  children,
}: {
  title: string
  hint?: string
  delay: number
  children: ReactNode
}) {
  const colors = useColors()
  return (
    <FadeIn delay={delay} duration={360} offsetY={FADE_IN_DOWN} layout={{ gap: spacing.xs }}>
      <Text variant="sectionHeading" color={colors.ink}>
        {title}
      </Text>
      {hint ? (
        <Text variant="meta" color={colors.inkFaint} layout={{ marginBottom: spacing.xs }}>
          {hint}
        </Text>
      ) : null}
      <View layout={{ marginTop: spacing.sm, gap: spacing.md }}>{children}</View>
    </FadeIn>
  )
}
