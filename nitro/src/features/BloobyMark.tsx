import { View } from 'nitro-ui-renderer'
import { Blooby, type BloobyRef, type BloobySource } from 'blooby-native'
import { useRef, useState } from 'react'

import nub from '@/assets/blooby/nub.blooby'
import nubMenuDark from '@/assets/blooby/nub-menu-dark.blooby'
import nubMorning from '@/assets/blooby/nub-morning.blooby'
import nubMorningDark from '@/assets/blooby/nub-morning-dark.blooby'
import nubEvening from '@/assets/blooby/nub-evening.blooby'
import nubEveningDark from '@/assets/blooby/nub-evening-dark.blooby'
import nubBronze from '@/assets/blooby/nub-bronze.blooby'
import nubBronzeDark from '@/assets/blooby/nub-bronze-dark.blooby'
import nubSilver from '@/assets/blooby/nub-silver.blooby'
import nubSilverDark from '@/assets/blooby/nub-silver-dark.blooby'
import nubGold from '@/assets/blooby/nub-gold.blooby'
import nubGoldDark from '@/assets/blooby/nub-gold-dark.blooby'
import type { Medal } from '@/lib/medals'
import { useColors, useScheme } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'

type Look = 'menu' | 'morning' | 'evening' | 'bronze' | 'silver' | 'gold'

// Soft fills bake the body color at export time, so each look is its own asset.
const SOURCES: Record<Look, { light: BloobySource; dark: BloobySource }> = {
  menu: { light: nub, dark: nubMenuDark },
  morning: { light: nubMorning, dark: nubMorningDark },
  evening: { light: nubEvening, dark: nubEveningDark },
  bronze: { light: nubBronze, dark: nubBronzeDark },
  silver: { light: nubSilver, dark: nubSilverDark },
  gold: { light: nubGold, dark: nubGoldDark },
}

export function medalLook(medal: Medal): Look {
  if (medal.kind === 'morning') return 'morning'
  if (medal.kind === 'evening') return 'evening'
  if (medal.kind === 'day') return medal.tier
  return 'menu'
}

function medalIcon(medal: Medal | null): 'medal' | 'sunny' | 'moon' {
  if (medal?.kind === 'morning') return 'sunny'
  if (medal?.kind === 'evening') return 'moon'
  return 'medal'
}

/** Animated Blooby character, with the old medal or logo if the view cannot load. */
export function BloobyMark({
  look,
  size,
  cheer = false,
  fallbackMedal = null,
  fallback = 'medal',
}: {
  look: Look
  size: number
  cheer?: boolean
  fallbackMedal?: Medal | null
  fallback?: 'medal' | 'logo'
}) {
  const colors = useColors()
  const dark = useScheme() === 'dark'
  const source = SOURCES[look][dark ? 'dark' : 'light']
  const player = useRef<BloobyRef | null>(null)
  const [failed, setFailed] = useState(false)

  if (failed) {
    if (fallback === 'logo') return <LogoFallback size={size} />
    const fill =
      fallbackMedal?.kind === 'day' && fallbackMedal.tier === 'gold'
        ? colors.honey
        : fallbackMedal?.kind === 'day' && fallbackMedal.tier === 'silver'
          ? colors.brandSoft
          : colors.surfaceAlt
    const ink = fallbackMedal?.kind === 'day' && fallbackMedal.tier === 'gold' ? colors.ink : colors.brandDeep
    return (
      <View
        layout={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 3,
        }}
        style={{ background: fill, cornerRadius: size / 2, borderColor: colors.honey }}
      >
        <Icon name={medalIcon(fallbackMedal)} size={Math.round(size * 0.4)} color={ink} />
      </View>
    )
  }

  return (
    <Blooby
      ref={player}
      source={source}
      fit="contain"
      overflow="visible"
      background="none"
      motion="system"
      pointer={false}
      label="Trove"
      layout={{ width: size, height: size }}
      onLoad={() => {
        if (cheer) player.current?.set('cheer')
      }}
      onError={() => setFailed(true)}
    />
  )
}

function LogoFallback({ size }: { size: number }) {
  const dots = [
    { color: '#5F7050', left: size * 0.04, top: size * 0.1 },
    { color: '#D29A40', left: size * 0.4, top: size * 0.1 },
    { color: '#C16E43', left: size * 0.22, top: size * 0.4 },
  ]
  const dot = size * 0.57
  return (
    <View layout={{ width: size, height: size }}>
      {dots.map((item) => (
        <View
          key={item.color}
          layout={{ position: 'absolute', width: dot, height: dot, left: item.left, top: item.top }}
          style={{ background: item.color, cornerRadius: dot / 2, opacity: 0.82 }}
        />
      ))}
    </View>
  )
}
