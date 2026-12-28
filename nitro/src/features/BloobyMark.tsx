import { View } from 'nitro-ui-renderer'
import { Blooby, type BloobyRef } from 'blooby-native'
import { useRef, useState } from 'react'

import nub from '@/assets/blooby/nub.blooby'
import nubBadge from '@/assets/blooby/nub-badge.blooby'
import type { Medal } from '@/lib/medals'
import { useColors, useScheme } from '@/theme/useColors'
import { Icon } from '@/ui/Icon'

type Palette = {
  body: string
  belly: string
  ink: string
  blush: string
  badge: string
  thread: string
  glow: string
}

const LIGHT: Record<string, Palette> = {
  menu: {
    body: '#4C6444',
    belly: '#FBF6EC',
    ink: '#2B2620',
    blush: '#E8A090',
    badge: '#D29A40',
    thread: '#F8EAD2',
    glow: '#F6E7C4',
  },
  morning: {
    body: '#D29A40',
    belly: '#FBF6EC',
    ink: '#2B2620',
    blush: '#E8A090',
    badge: '#4C6444',
    thread: '#E7ECDD',
    glow: '#F6E7C4',
  },
  evening: {
    body: '#5B6E7A',
    belly: '#FBF6EC',
    ink: '#2B2620',
    blush: '#C9A0B0',
    badge: '#7C6E9A',
    thread: '#E4D9F0',
    glow: '#D9D0E8',
  },
  bronze: {
    body: '#A6572F',
    belly: '#FBF6EC',
    ink: '#2B2620',
    blush: '#E8A090',
    badge: '#C16E43',
    thread: '#F3D2C0',
    glow: '#F0D0BE',
  },
  silver: {
    body: '#6E7568',
    belly: '#FBF6EC',
    ink: '#2B2620',
    blush: '#E8A090',
    badge: '#B7B3A8',
    thread: '#F2EAD9',
    glow: '#E4E0D6',
  },
  gold: {
    body: '#E0B15A',
    belly: '#FBF6EC',
    ink: '#2B2620',
    blush: '#E8A090',
    badge: '#C2922F',
    thread: '#F8EAD2',
    glow: '#F6E7C4',
  },
}

const DARK: Record<string, Palette> = {
  menu: { ...LIGHT.menu, body: '#86A277', belly: '#F2EAD9', ink: '#1A1713' },
  morning: { ...LIGHT.morning, body: '#DDA852', badge: '#86A277' },
  evening: { ...LIGHT.evening, body: '#8AA0AE', badge: '#9B8BB8' },
  bronze: { ...LIGHT.bronze, body: '#C9845A', badge: '#D48962' },
  silver: { ...LIGHT.silver, body: '#C2B5A2', badge: '#D5D0C6', ink: '#1A1713' },
  gold: { ...LIGHT.gold, body: '#E6C06A', badge: '#DDA852' },
}

export function medalLook(medal: Medal): keyof typeof LIGHT {
  if (medal.kind === 'morning') return 'morning'
  if (medal.kind === 'evening') return 'evening'
  if (medal.kind === 'day') return medal.tier
  return 'menu'
}

function paletteFor(look: keyof typeof LIGHT, dark: boolean): Palette {
  return (dark ? DARK : LIGHT)[look] ?? LIGHT.menu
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
  badge = false,
  fallbackMedal = null,
  fallback = 'medal',
}: {
  look: keyof typeof LIGHT
  size: number
  cheer?: boolean
  badge?: boolean
  fallbackMedal?: Medal | null
  fallback?: 'medal' | 'logo'
}) {
  const colors = useColors()
  const dark = useScheme() === 'dark'
  const palette = paletteFor(look, dark)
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
      source={badge ? nubBadge : nub}
      colors={palette}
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
