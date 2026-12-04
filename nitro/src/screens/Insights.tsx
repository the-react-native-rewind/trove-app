// Ported from src/app/insights.tsx.
//
// Dropped: the bars growing to their width, and each block fading in. Both
// were Reanimated animations with no NitroUI equivalent (a view's width
// cannot be animated), so bars are drawn at their final width. The hero
// percentage still counts up. The letter spacing on the "Completion" kicker
// is gone too.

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
import { ProPreview } from '@/features/ProPreview'
import { hapticSelection } from '@/lib/haptics'
import { colors, radii, resolveAccent, spacing } from '@/theme/tokens'
import { EmptyState } from '@/ui/EmptyState'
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

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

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

/** A horizontal bar filled to `fraction` of its width. */
function Bar({ fraction, color = colors.brand, height = 8 }: { fraction: number; color?: string; height?: number }) {
  return (
    <View
      layout={{ height, overflow: 'hidden', alignSelf: 'stretch' }}
      style={{ background: colors.hairline, cornerRadius: height }}
    >
      <View
        layout={{ height, width: `${Math.round(clamp01(fraction) * 100)}%` }}
        style={{ background: color, cornerRadius: height }}
      />
    </View>
  )
}

function RangeToggle({ range, onChange }: { range: InsightsRange; onChange: (next: InsightsRange) => void }) {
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
  const insets = useSafeAreaInsets()
  const [range, setRange] = useState<InsightsRange>(30)
  const { isPro, isLoading: proLoading } = usePro()
  const { data, isLoading, isError } = useInsights(range)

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
  return (
    <>
      <CompletionHero data={data} range={range} />

      {data.circles.length > 0 ? (
        <Section title="Where you finish" hint="Completed lines by circle">
          <View layout={{ gap: spacing.md }}>
            {data.circles.map((circle) => (
              <CircleRow key={circle.name} circle={circle} />
            ))}
          </View>
        </Section>
      ) : null}

      {data.routines.length > 0 ? (
        <Section title="Routines" hint="How often each routine gets done">
          <View layout={{ gap: spacing.md }}>
            {data.routines.map((routine) => (
              <RoutineRow key={routine.key} routine={routine} />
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
  const animated = useCountUp(data.completionRate)
  return (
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
        <Bar fraction={data.completionRate} height={12} />
      </View>
      <Text variant="body" color={colors.inkSoft} center>
        {heroBody(data, range)}
      </Text>
    </View>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View layout={{ gap: spacing.xs }}>
      <Text variant="sectionHeading" color={colors.ink}>
        {title}
      </Text>
      {hint ? (
        <Text variant="meta" color={colors.inkFaint} layout={{ marginBottom: spacing.xs }}>
          {hint}
        </Text>
      ) : null}
      <View layout={{ marginTop: spacing.sm }}>{children}</View>
    </View>
  )
}

function CircleRow({ circle }: { circle: CircleStat }) {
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
      <Bar fraction={circle.total ? circle.done / circle.total : 0} height={6} />
    </View>
  )
}

function RoutineRow({ routine }: { routine: RoutineStat }) {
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
      <Bar fraction={rate} color={color} height={6} />
    </View>
  )
}
