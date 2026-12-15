// Ported from src/app/space/[id]/members.tsx.
//
// Changed: the address is also trimmed and lowercased before the invite is
// created.

import { View } from 'nitro-ui-renderer'
import { useState, type ReactNode } from 'react'

import {
  useCreateInvite,
  usePendingInvites,
  useRemoveMember,
  useRevokeInvite,
  useRoster,
  useUpdateMemberRole,
} from '@/data/members'
import { useProjectMembers, useProjects, useSetMemberProjects } from '@/data/projects'
import { useSpaces } from '@/data/spaces'
import { OptionChips } from '@/features/form'
import { inviteUrl } from '@/lib/links'
import { canManage, ROLE_LABELS, type Invite, type RosterMember, type SpaceRole } from '@/lib/types'
import { useParams } from '@/nav/navigation'
import { shareText } from '@/platform/share'
import { useAuth } from '@/providers/AuthProvider'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Avatar } from '@/ui/Avatar'
import { Button } from '@/ui/Button'
import { Icon } from '@/ui/Icon'
import { AccentDot } from '@/ui/Indicators'
import { Pressable } from '@/ui/Pressable'
import { Sheet } from '@/ui/Sheet'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

const INVITE_ROLES: { value: SpaceRole; label: string }[] = [
  { value: 'member', label: 'Member' },
  { value: 'admin', label: 'Admin' },
  { value: 'viewer', label: 'Viewer' },
]

const ROLE_DESCRIPTIONS: Record<SpaceRole, string> = {
  owner: 'Created the circle. Full control, including deleting it.',
  admin: 'Can add and remove people and invites, and change any task.',
  member: 'Can add, edit, and complete tasks in this circle.',
  viewer: 'Can see the board but not change anything.',
}

const memberRowLayout = {
  flexDirection: 'row',
  alignItems: 'center',
  gap: spacing.md,
  paddingVertical: spacing.sm,
} as const
const memberTextLayout = { flex: 1, gap: 2 }
const manageRowLayout = { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingLeft: 50 } as const
const projectBlockLayout = { width: '100%', gap: spacing.xs } as const

/** A pill in the manage rows. `on` gives it the selected green wash. */
function ManageChip({
  on = false,
  onPress,
  children,
}: {
  on?: boolean
  onPress: () => void
  children: ReactNode
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      layout={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs + 2,
      }}
      style={{ background: on ? colors.brandSoft : colors.surfaceAlt, cornerRadius: radii.pill }}
    >
      {children}
    </Pressable>
  )
}

export function SpaceMembers() {
  const colors = useColors()
  const { id: spaceId } = useParams<'SpaceMembers'>()
  const { userId } = useAuth()
  const { data: spaces = [] } = useSpaces()
  const myRole = spaces.find((s) => s.id === spaceId)?.role
  const manager = canManage(myRole)

  const { data: roster = [] } = useRoster(spaceId)
  const { data: invites = [] } = usePendingInvites(spaceId)
  const createInvite = useCreateInvite(spaceId)
  const revokeInvite = useRevokeInvite(spaceId)
  const updateRole = useUpdateMemberRole(spaceId)
  const removeMember = useRemoveMember(spaceId)
  const { data: projects = [] } = useProjects(spaceId)
  const { data: projectMembers = [] } = useProjectMembers(spaceId)
  const setMemberProjects = useSetMemberProjects(spaceId)

  const [email, setEmail] = useState('')
  const [role, setRole] = useState<SpaceRole>('member')
  const [agent, setAgent] = useState(false)
  const [inviteProjects, setInviteProjects] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [managingId, setManagingId] = useState<string | null>(null)

  async function shareInvite(invite: Invite) {
    // https, not trove://: chat apps and email do not make trove:// tappable,
    // and the web page offers the download to people without Trove.
    const url = inviteUrl(invite.token)
    await shareText(`Join my circle on Trove: ${url}`)
  }

  async function onInvite() {
    setError(null)
    // NitroUI inputs cannot turn off auto-capitalisation, so a capital typed
    // by the keyboard is folded here.
    const trimmed = email.trim().toLowerCase()
    if (!trimmed.includes('@')) {
      setError('Enter a valid email address.')
      return
    }
    try {
      const invite = await createInvite.mutateAsync({
        email: trimmed,
        role,
        isAgent: agent,
        projectIds: inviteProjects,
      })
      setEmail('')
      setAgent(false)
      setInviteProjects([])
      await shareInvite(invite)
    } catch {
      setError('We could not create that invite. Try again.')
    }
  }

  function manageMember(member: RosterMember) {
    if (!manager || member.role === 'owner' || member.user_id === userId) return
    setManagingId((current) => (current === member.id ? null : member.id))
  }

  return (
    <Sheet title="Members">
      {manager ? (
        <View
          layout={{ padding: spacing.lg, gap: spacing.md, borderWidth: 1 }}
          style={{ background: colors.surface, borderColor: colors.hairline, cornerRadius: radii.card }}
        >
          <Text variant="cardTitle">Invite by email</Text>
          <Text variant="meta" color={colors.inkFaint}>
            Free, no per-person cost. They join the moment they open the link.
          </Text>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="friend@example.com"
            keyboardType="email-address"
            autoComplete="email"
          />
          <OptionChips label="Role" options={INVITE_ROLES} value={role} onChange={setRole} />
          <Text variant="meta" color={colors.inkSoft} layout={{ marginTop: -spacing.xs, marginLeft: 2 }}>
            {ROLE_DESCRIPTIONS[role]}
          </Text>
          <Pressable
            onPress={() => setAgent((current) => !current)}
            layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
          >
            <Icon
              name={agent ? 'checkbox' : 'square-outline'}
              size={22}
              color={agent ? colors.brandDeep : colors.inkSoft}
            />
            <View layout={memberTextLayout}>
              <Text variant="bodyMedium">This invite is for an agent</Text>
              <Text variant="meta" color={colors.inkFaint}>
                Agents are bots. People stay the default.
              </Text>
            </View>
          </Pressable>
          {projects.length > 0 ? (
            <View layout={projectBlockLayout}>
              <Text variant="label" color={colors.inkFaint}>
                Projects
              </Text>
              <Text variant="meta" color={colors.inkFaint}>
                Optional. Leave them off and they see the whole circle. Pick one or more to limit them, including an
                agent, to those projects.
              </Text>
              <View layout={manageRowLayout}>
                {projects.map((project) => {
                  const on = inviteProjects.includes(project.id)
                  return (
                    <ManageChip
                      key={project.id}
                      on={on}
                      onPress={() =>
                        setInviteProjects((current) =>
                          current.includes(project.id)
                            ? current.filter((id) => id !== project.id)
                            : [...current, project.id],
                        )
                      }
                    >
                      <AccentDot color={project.color} size={8} />
                      <Text variant="meta" color={on ? colors.brandDeep : colors.inkSoft}>
                        {project.name}
                      </Text>
                    </ManageChip>
                  )
                })}
              </View>
            </View>
          ) : null}
          {error ? (
            <Text variant="meta" color={colors.priorityHigh}>
              {error}
            </Text>
          ) : null}
          <Button label="Create invite link" onPress={() => void onInvite()} loading={createInvite.isPending} />
        </View>
      ) : null}

      <View layout={{ gap: spacing.sm }}>
        <Text variant="label" color={colors.inkFaint}>
          People
        </Text>
        {roster.map((m) => {
          const manageable = manager && m.role !== 'owner' && m.user_id !== userId
          return (
            <View key={m.id}>
              <Pressable onPress={() => manageMember(m)} disabled={!manageable} layout={memberRowLayout}>
                <Avatar name={m.profile?.display_name} uri={m.profile?.avatar_url} size={38} />
                <View layout={memberTextLayout}>
                  <Text variant="bodyMedium" numberOfLines={1}>
                    {m.profile?.display_name ?? 'Member'}
                    {m.user_id === userId ? ' (you)' : ''}
                  </Text>
                  <Text variant="meta" color={colors.inkFaint}>
                    {ROLE_LABELS[m.role as SpaceRole]}
                    {m.is_agent ? ' · Agent' : ''}
                  </Text>
                </View>
                {manageable ? (
                  <Text variant="meta" color={colors.brand}>
                    {managingId === m.id ? 'Close' : 'Manage'}
                  </Text>
                ) : null}
              </Pressable>
              {managingId === m.id ? (
                <View layout={manageRowLayout}>
                  {(['admin', 'member', 'viewer'] as SpaceRole[]).map((nextRole) => (
                    <ManageChip
                      key={nextRole}
                      onPress={() => {
                        updateRole.mutate({ memberId: m.id, role: nextRole })
                        setManagingId(null)
                      }}
                    >
                      <Text variant="meta" color={colors.brandDeep}>
                        {ROLE_LABELS[nextRole]}
                      </Text>
                    </ManageChip>
                  ))}
                  {projects.length > 0 ? (
                    <View layout={projectBlockLayout}>
                      <Text variant="meta" color={colors.inkFaint}>
                        Projects. All off means the whole circle.
                      </Text>
                      <View layout={manageRowLayout}>
                        {projects.map((project) => {
                          const selected = projectMembers.some(
                            (row) => row.user_id === m.user_id && row.project_id === project.id,
                          )
                          return (
                            <ManageChip
                              key={project.id}
                              on={selected}
                              onPress={() => {
                                const current = projectMembers
                                  .filter((row) => row.user_id === m.user_id)
                                  .map((row) => row.project_id)
                                const next = selected
                                  ? current.filter((id) => id !== project.id)
                                  : [...current, project.id]
                                setMemberProjects.mutate({ userId: m.user_id, projectIds: next })
                              }}
                            >
                              <AccentDot color={project.color} size={8} />
                              <Text variant="meta" color={selected ? colors.brandDeep : colors.inkSoft}>
                                {project.name}
                              </Text>
                            </ManageChip>
                          )
                        })}
                      </View>
                    </View>
                  ) : null}
                  <ManageChip
                    onPress={() => {
                      removeMember.mutate(m.id)
                      setManagingId(null)
                    }}
                  >
                    <Text variant="meta" color={colors.priorityHigh}>
                      Remove
                    </Text>
                  </ManageChip>
                </View>
              ) : null}
            </View>
          )
        })}
      </View>

      {manager && invites.length > 0 ? (
        <View layout={{ gap: spacing.sm }}>
          <Text variant="label" color={colors.inkFaint}>
            Pending invites
          </Text>
          {invites.map((inv) => (
            <View key={inv.id} layout={memberRowLayout}>
              <View layout={memberTextLayout}>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {inv.email}
                </Text>
                <Text variant="meta" color={colors.inkFaint}>
                  {ROLE_LABELS[inv.role as SpaceRole]}
                  {inv.is_agent ? ' · Agent' : ''} · pending
                </Text>
              </View>
              <Pressable
                onPress={() => void shareInvite(inv).catch(() => undefined)}
                layout={{ paddingVertical: spacing.sm }}
              >
                <Text variant="meta" color={colors.brand}>
                  Share
                </Text>
              </Pressable>
              <Pressable onPress={() => revokeInvite.mutate(inv.id)} layout={{ paddingVertical: spacing.sm }}>
                <Text variant="meta" color={colors.priorityHigh}>
                  Revoke
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </Sheet>
  )
}
