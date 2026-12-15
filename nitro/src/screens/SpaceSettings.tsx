// Ported from src/app/space/[id]/settings.tsx.
//
// Dropped: word capitalisation on the name field (NitroUI inputs cannot set it).

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useLeaveSpace } from '@/data/members'
import { useDeleteSpace, useSpaces, useUpdateSpace } from '@/data/spaces'
import { ColorPicker } from '@/features/form'
import { confirmDialog } from '@/lib/dialog'
import { canManage } from '@/lib/types'
import { useNav, useParams } from '@/nav/navigation'
import { useSelectedSpace } from '@/providers/SpaceProvider'
import { resolveAccent, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

export function SpaceSettings() {
  const colors = useColors()
  const { id: spaceId } = useParams<'SpaceSettings'>()
  const nav = useNav()
  const { setSelectedSpaceId } = useSelectedSpace()
  const { data: spaces = [] } = useSpaces()
  const space = spaces.find((s) => s.id === spaceId)

  const updateSpace = useUpdateSpace()
  const deleteSpace = useDeleteSpace()
  const leaveSpace = useLeaveSpace()

  const [name, setName] = useState(space?.name ?? '')
  const [color, setColor] = useState(space?.color ?? 'sage')
  const [seenSpaceId, setSeenSpaceId] = useState(space?.id)
  if (space && space.id !== seenSpaceId) {
    setSeenSpaceId(space.id)
    setName(space.name)
    setColor(space.color)
  }

  if (!space) {
    return (
      <Sheet title="Circle settings">
        <Text variant="body" color={colors.inkSoft}>
          This circle is no longer available.
        </Text>
      </Sheet>
    )
  }

  const manager = canManage(space.role)
  const isOwner = space.role === 'owner'
  const dirty = name.trim() !== space.name || resolveAccent(color) !== resolveAccent(space.color)

  async function onSave() {
    if (!name.trim()) return
    await updateSpace.mutateAsync({ id: space!.id, name, color })
  }

  async function onDelete() {
    const confirmed = await confirmDialog({
      title: `Delete ${space!.name}?`,
      message: 'This permanently removes the circle and all its tasks for everyone. This cannot be undone.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep circle',
      destructive: true,
    })
    if (!confirmed) return
    await deleteSpace.mutateAsync(space!.id)
    setSelectedSpaceId('all')
    nav.back()
  }

  async function onLeave() {
    const confirmed = await confirmDialog({
      title: `Leave ${space!.name}?`,
      message: 'You will no longer see this circle or its tasks.',
      confirmLabel: 'Leave',
      cancelLabel: 'Stay',
      destructive: true,
    })
    if (!confirmed) return
    await leaveSpace.mutateAsync(space!.id)
    setSelectedSpaceId('all')
    nav.back()
  }

  return (
    <Sheet
      title="Circle settings"
      footer={
        manager && dirty ? (
          <Button label="Save changes" onPress={() => void onSave()} loading={updateSpace.isPending} />
        ) : undefined
      }
    >
      {manager ? (
        <>
          <TextField label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
          <ColorPicker value={color} onChange={setColor} />
        </>
      ) : (
        <View layout={{ gap: spacing.sm }}>
          <Text variant="screenTitle">{space.name}</Text>
          <Text variant="meta" color={colors.inkFaint}>
            Only owners and admins can change this circle.
          </Text>
        </View>
      )}

      <View layout={{ marginTop: spacing.xl }}>
        {isOwner ? (
          space.is_default ? (
            <Text variant="meta" color={colors.inkFaint}>
              Personal is your private circle. It cannot be deleted.
            </Text>
          ) : (
            <Button label="Delete circle" variant="danger" onPress={() => void onDelete()} />
          )
        ) : (
          <Button label="Leave circle" variant="danger" onPress={() => void onLeave()} />
        )}
      </View>
    </Sheet>
  )
}
