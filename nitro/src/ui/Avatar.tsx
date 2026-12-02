import { View } from 'nitro-ui-renderer'

import { colors } from '@/theme/tokens'

import { RemoteImage } from './RemoteImage'
import { Text } from './Text'

function initials(name: string | null | undefined): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return parts.map((part) => part[0]?.toUpperCase() ?? '').join('') || '?'
}

export function Avatar({
  name,
  uri,
  size = 28,
  tint = colors.brandSoft,
}: {
  name: string | null | undefined
  uri?: string | null
  size?: number
  tint?: string
}) {
  if (uri) {
    return (
      <RemoteImage
        uri={uri}
        layout={{ width: size, height: size, overflow: 'hidden' }}
        style={{ cornerRadius: size / 2 }}
      />
    )
  }
  return (
    <View
      layout={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      style={{ background: tint, cornerRadius: size / 2 }}
    >
      <Text font="HankenGrotesk_600SemiBold" size={size * 0.4} color={colors.brandDeep}>
        {initials(name)}
      </Text>
    </View>
  )
}

export function AvatarStack({
  people,
  size = 26,
  max = 3,
  ringColor = colors.surface,
}: {
  people: { id: string; display_name: string | null; avatar_url?: string | null }[]
  size?: number
  max?: number
  ringColor?: string
}) {
  if (people.length === 0) return null
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center' }}>
      {shown.map((person, index) => (
        <View
          key={person.id}
          layout={{ borderWidth: 2, marginLeft: index === 0 ? 0 : -Math.round(size * 0.35) }}
          style={{ borderColor: ringColor, cornerRadius: 999 }}
        >
          <Avatar name={person.display_name} uri={person.avatar_url} size={size} />
        </View>
      ))}
      {extra > 0 ? (
        <Text variant="meta" color={colors.inkFaint} layout={{ marginLeft: 4 }}>
          +{extra}
        </Text>
      ) : null}
    </View>
  )
}
