// Ported from src/app/space-new.tsx.
//
// Nothing changed beyond the kit swap.

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { FREE_CIRCLES, usePro } from '@/data/pro'
import { useCreateSpace, useSpaces } from '@/data/spaces'
import { ColorPicker } from '@/features/form'
import { ProSheet } from '@/features/ProSheet'
import { useNav } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { useSelectedSpace } from '@/providers/SpaceProvider'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Spinner } from '@/ui/Spinner'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

export function SpaceNew() {
  const colors = useColors()
  const nav = useNav()
  const { setSelectedSpaceId } = useSelectedSpace()
  const createSpace = useCreateSpace()
  const { userId } = useAuth()
  const { data: spaces = [], isLoading: spacesLoading } = useSpaces()

  const [name, setName] = useState('')
  const [color, setColor] = useState('sage')
  const [error, setError] = useState<string | null>(null)
  const { isPro, isLoading: proLoading } = usePro()
  const [hitLimit, setHitLimit] = useState(false)
  // Only circles you own count. Circles you were invited into are always free.
  const ownedCircles = spaces.filter((space) => !space.is_default && space.owner_id === userId).length

  async function onCreate() {
    setError(null)
    if (!name.trim()) {
      setError('Give your circle a name, like Home or Garden.')
      return
    }
    try {
      const space = await createSpace.mutateAsync({ name, color })
      setSelectedSpaceId(space.id)
      nav.back()
    } catch (e) {
      // The database enforces the free limit too (migration 0037).
      if (String((e as { message?: string } | null)?.message ?? '').includes('trove_pro_required')) {
        setHitLimit(true)
        return
      }
      setError('We could not create that circle. Try again.')
    }
  }

  if (proLoading || spacesLoading) {
    return (
      <Sheet title="New circle">
        <View layout={{ alignItems: 'center' }}>
          <Spinner />
        </View>
      </Sheet>
    )
  }

  if (hitLimit || (!isPro && ownedCircles >= FREE_CIRCLES)) {
    return (
      <ProSheet
        title="Room for every circle"
        body={`Free Trove gives you ${FREE_CIRCLES} circles plus Personal. Add as many as you like with Pro — inviting people is always free.`}
      />
    )
  }

  return (
    <Sheet
      title="New circle"
      footer={<Button label="Create circle" onPress={() => void onCreate()} loading={createSpace.isPending} />}
    >
      <View layout={{ gap: spacing.xs }}>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="Home, Garden, Community..."
          autoFocus
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={() => void onCreate()}
        />
        <Text variant="meta" color={colors.inkFaint} layout={{ marginLeft: 2, marginTop: spacing.xs }}>
          Yours alone until you add someone.
        </Text>
      </View>

      <ColorPicker value={color} onChange={setColor} />

      {error ? (
        <Text variant="meta" color={colors.priorityHigh}>
          {error}
        </Text>
      ) : null}
    </Sheet>
  )
}
