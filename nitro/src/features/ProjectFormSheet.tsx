// Ported from src/components/ProjectFormSheet.tsx. Nothing dropped.

import { useState } from 'react'

import { useCreateProject, useUpdateProject } from '@/data/projects'
import type { Project } from '@/lib/types'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { FadeSheet, SheetBottom } from '@/ui/FadeSheet'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

import { ColorPicker } from '@/features/form'

export function ProjectFormSheet({
  visible,
  spaceId,
  project,
  onClose,
}: {
  visible: boolean
  spaceId: string
  /** When set, the sheet edits this project instead of creating one. */
  project?: Project | null
  onClose: () => void
}) {
  const colors = useColors()
  const create = useCreateProject(spaceId)
  const update = useUpdateProject(spaceId)
  const editing = Boolean(project)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState('sage')
  const [error, setError] = useState<string | null>(null)
  const [wasOpen, setWasOpen] = useState(visible)
  if (visible && !wasOpen) {
    setWasOpen(true)
    setName(project?.name ?? '')
    setDescription(project?.description ?? '')
    setColor(project?.color ?? 'sage')
    setError(null)
  } else if (!visible && wasOpen) {
    setWasOpen(false)
  }

  async function onSave() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Give the project a name.')
      return
    }
    setError(null)
    try {
      if (project) {
        await update.mutateAsync({
          id: project.id,
          name: trimmed,
          color,
          description: description.trim() || null,
        })
      } else {
        await create.mutateAsync({
          name: trimmed,
          color,
          description: description.trim() || null,
        })
      }
      onClose()
    } catch {
      setError(editing ? 'Could not save that project. Try again.' : 'Could not create that project. Try again.')
    }
  }

  const pending = editing ? update.isPending : create.isPending

  return (
    <FadeSheet visible={visible} onClose={onClose} scroll>
      <SheetBottom
        layout={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}
        style={{ background: colors.surface, cornerRadius: radii.lg, maskedCorners: ['topLeft', 'topRight'] }}
      >
        <Text variant="sectionHeading">{editing ? 'Edit project' : 'New project'}</Text>
        <TextField label="Name" value={name} onChangeText={setName} placeholder="Greenhouse" autoFocus />
        <TextField label="Description" value={description} onChangeText={setDescription} placeholder="Optional" />
        <ColorPicker value={color} onChange={setColor} />
        {error ? (
          <Text variant="meta" color={colors.priorityHigh}>
            {error}
          </Text>
        ) : null}
        <Button
          label={editing ? 'Save project' : 'Create project'}
          onPress={() => void onSave()}
          loading={pending}
        />
      </SheetBottom>
    </FadeSheet>
  )
}
