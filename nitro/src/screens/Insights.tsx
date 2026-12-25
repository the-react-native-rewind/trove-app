// Ported from src/app/insights.tsx.
//
// The bars grow to their length and each block fades in and rises, with the
// Expo screen's delays and durations. Both are kit animations: GrowBar slides
// a full-width fill in behind a clip (a view's width cannot be animated), and
// FadeIn stands in for Reanimated's entering animations. The hero percentage
// counts up as before.
//
// Dropped: the letter spacing on the "Completion" kicker.

import { useSafeAreaInsets, View } from 'nitro-ui-renderer'
import { useEffect, useState, type ReactNode } from 'react'

import {
  useInsights,
  type CircleStat,
  type InsightsRange,
  type InsightsSummary,
  type RoutineStat,
} from '@/data/insights'
import { usePro } from '@/data/pro'
import { useTodayList } from '@/data/today'
import { ProPreview } from '@/features/ProPreview'
import { DayMedalStrip } from '@/features/today/DayMedalStrip'
import { hapticSelection } from '@/lib/haptics'
import { earnedMedals } from '@/lib/medals'
import { localToday } from '@/lib/today'
import { radii, resolveAccent, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { EmptyState } from '@/ui/EmptyState'
import { FADE_IN_DOWN, FadeIn } from '@/ui/FadeIn'
import { GrowBar } from '@/ui/GrowBar'
import { Header } from '@/ui/Header'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Scroll } from '@/ui/Scroll'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'

const RANGES: { value: InsightsRange; label: string }[] = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 'all', label: 'All time' },
]

function heroBody(data: InsightsSummary, range: InsightsRange): string {
  const span = range === 'all' ? 'so far' : range === 7 ? 'in the last 7 days' : 'in the last 30 days'
  return `You ticked off ${data.doneLines} of the ${data.totalLines} lines you wrote ${span}.`
}

function footnote(range: InsightsRange): string {
  return range === 'all' ? 'All time.' : `Over the last ${range} days.`
}

/** A number that eases from 0 to its target whenever the target changes. */
function useCountUp(target: number, duration = 750): number {
  const [value, setValue] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = Date.now()
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration)
      setValue(target * (1 - (1 - t) ** 3))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return value
}

function RangeToggle({ range, onChange }: { range: InsightsRange; onChange: (next: InsightsRange) => void }) {
  const colors = useColors()
  return (
    <View
      layout={{ flexDirection: 'row', gap: spacing.xs, padding: 3 }}
      style={{ background: colors.surfaceAlt, cornerRadius: radii.pill }}
    >
      {RANGES.map((option) => {
        const selected = option.value === range
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => {
              if (!selected) hapticSelection()
              onChange(option.value)
            }}
            layout={{ flex: 1, alignItems: 'center', paddingVertical: spacing.sm }}
            style={{ background: selected ? colors.brandSoft : undefined, cornerRadius: radii.pill }}
          >
            <Text variant="meta" color={selected ? colors.brandDeep : colors.inkSoft}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Insights() {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const [range, setRange] = useState<InsightsRange>(30)
  const { isPro, isLoading: proLoading } = usePro()
  const { data, isLoading, isError } = useInsights(range)
  const today = localToday()
  const todayLines = useTodayList(today)
  const todayMedals = earnedMedals(todayLines.data ?? [], today)

  if (!proLoading && !isPro) {
    return (
      <ProPreview
        title="See what you’re finishing"
        body="What’s getting done across your circles, and where it slips. It’s part of Trove Pro."
      />
    )
  }

  return (
    <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
      <Header title="Insights" />
      <Scroll
        layout={{ flex: 1 }}
        contentLayout={{
          paddingHorizontal: spacing.lg,
          gap: spacing.xl,
          paddingTop: spacing.sm,
          paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.xl,
        }}
      >
        <RangeToggle range={range} onChange={setRange} />
        {todayMedals.length > 0 ? (
          <View layout={{ gap: spacing.xs }}>
            <Text variant="sectionHeading">Today’s medals</Text>
            <DayMedalStrip medals={todayMedals} padded={false} />
          </View>
        ) : null}
        {isLoading ? (
          <View layout={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
            <Spinner />
          </View>
        ) : isError ? (
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load insights" body="Go back and try again." />
        ) : !data || data.totalLines === 0 ? (
          <EmptyState
            icon="stats-chart-outline"
            title="Nothing to chart yet"
            body="Tick a few lines and your patterns show up here. Try a wider range above."
          />
        ) : (
          <Summary data={data} range={range} />
        )}
      </Scroll>
    </View>
  )
}

function Summary({ data, range }: { data: InsightsSummary; range: InsightsRange }) {
  const colors = useColors()
  return (
    <>
      <CompletionHero data={data} range={range} />

      {data.circles.length > 0 ? (
        <Section title="Where you finish" hint="Completed lines by circle" delay={120}>
          <View layout={{ gap: spacing.md }}>
            {data.circles.map((circle, i) => (
              <CircleRow key={circle.name} circle={circle} delay={160 + i * 60} />
            ))}
          </View>
        </Section>
      ) : null}

      {data.routines.length > 0 ? (
        <Section title="Routines" hint="How often each routine gets done" delay={200}>
          <View layout={{ gap: spacing.md }}>
            {data.routines.map((routine, i) => (
              <RoutineRow key={routine.key} routine={routine} delay={240 + i * 60} />
            ))}
          </View>
        </Section>
      ) : null}

      <Text variant="meta" color={colors.inkFaint} center layout={{ marginTop: spacing.sm }}>
        {footnote(range)}
      </Text>
    </>
  )
}

function CompletionHero({ data, range }: { data: InsightsSummary; range: InsightsRange }) {
  const colors = useColors()
  const animated = useCountUp(data.completionRate)
  return (
    <FadeIn duration={380} offsetY={FADE_IN_DOWN}>
      <View
        layout={{ paddingVertical: spacing.xl, paddingHorizontal: spacing.lg, alignItems: 'center', gap: spacing.xs }}
        style={{ background: colors.surfaceAlt, cornerRadius: radii.lg }}
      >
        <Text variant="meta" color={colors.inkSoft} uppercase>
          Completion
        </Text>
        <Text font="Fraunces_600SemiBold" size={72} lineHeight={80} color={colors.brand}>
          {Math.round(animated * 100)}%
        </Text>
        <View layout={{ alignSelf: 'stretch', marginTop: spacing.sm, marginBottom: spacing.sm }}>
          <GrowBar fraction={data.completionRate} height={12} delay={120} />
        </View>
        <Text variant="body" color={colors.inkSoft} center>
          {heroBody(data, range)}
        </Text>
      </View>
    </FadeIn>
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
    <FadeIn delay={delay} duration={380} offsetY={FADE_IN_DOWN} layout={{ gap: spacing.xs }}>
      <Text variant="sectionHeading" color={colors.ink}>
        {title}
      </Text>
      {hint ? (
        <Text variant="meta" color={colors.inkFaint} layout={{ marginBottom: spacing.xs }}>
          {hint}
        </Text>
      ) : null}
      <View layout={{ marginTop: spacing.sm }}>{children}</View>
    </FadeIn>
  )
}

function CircleRow({ circle, delay }: { circle: CircleStat; delay: number }) {
  const colors = useColors()
  return (
    <View layout={{ gap: spacing.xs }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AccentDot color={circle.name === 'Personal' ? colors.inkFaint : resolveAccent(circle.color)} size={8} />
        <Text variant="body" color={colors.ink} numberOfLines={1} layout={{ flex: 1 }}>
          {circle.name}
        </Text>
        <Text variant="meta" color={colors.inkSoft}>
          {circle.done}/{circle.total}
        </Text>
      </View>
      <GrowBar fraction={circle.total ? circle.done / circle.total : 0} height={6} delay={delay} />
    </View>
  )
}

function RoutineRow({ routine, delay }: { routine: RoutineStat; delay: number }) {
  const colors = useColors()
  const rate = routine.total ? routine.done / routine.total : 0
  // Green when kept, warm amber when it is slipping.
  const color = rate >= 0.5 ? colors.brand : colors.honey
  return (
    <View layout={{ gap: spacing.xs }}>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text variant="body" color={colors.ink} numberOfLines={1} layout={{ flex: 1 }}>
          {routine.label}
        </Text>
        <Text variant="meta" color={colors.inkSoft}>
          {routine.done}/{routine.total} · {Math.round(rate * 100)}%
        </Text>
      </View>
      <GrowBar fraction={rate} color={color} height={6} delay={delay} />
    </View>
  )
}
