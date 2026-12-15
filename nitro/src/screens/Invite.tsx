// Ported from src/app/invite/[token].tsx.
//
// Changed for NitroUI:
// - The kit's EmptyState stretches to fill its parent. Inside the sheet's
//   scrolling content there is no height to fill, so it gets a wrapper with a
//   minimum height to centre in.

import { View } from 'nitro-ui-renderer'
import { useEffect, useState } from 'react'

import { useAcceptInvite } from '@/data/members'
import { clearPendingInvite, rememberPendingInvite } from '@/lib/pendingInvite'
import { useNav, useParams } from '@/nav/navigation'
import { useAuth } from '@/providers/AuthProvider'
import { useSelectedSpace } from '@/providers/SpaceProvider'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { Sheet } from '@/ui/Sheet'
import { Text } from '@/ui/Text'

export function Invite() {
  const colors = useColors()
  const { token } = useParams<'Invite'>()
  const nav = useNav()
  const { session } = useAuth()
  const { setSelectedSpaceId } = useSelectedSpace()
  const acceptInvite = useAcceptInvite()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (token) void rememberPendingInvite(token)
  }, [token])

  async function onJoin() {
    setError(null)
    try {
      const spaceId = await acceptInvite.mutateAsync(token)
      await clearPendingInvite()
      setSelectedSpaceId(spaceId)
      nav.home()
    } catch (e) {
      const message = e instanceof Error ? e.message : 'This invite could not be accepted.'
      setError(message)
    }
  }

  async function onNotNow() {
    await clearPendingInvite()
    if (session) nav.home()
    else nav.replace('SignIn')
  }

  return (
    <Sheet
      title="Join a circle"
      footer={
        session ? (
          <Button label="Join circle" onPress={() => void onJoin()} loading={acceptInvite.isPending} />
        ) : undefined
      }
    >
      <View layout={{ gap: spacing.lg }}>
        <View layout={{ minHeight: 240 }}>
          <EmptyState
            icon="mail-open-outline"
            title="You have been invited"
            body="Join this circle and you will see the whole shared list, plus everything assigned to you across your other circles."
          />
        </View>
        {session ? null : (
          <View layout={{ alignItems: 'center', gap: spacing.md }}>
            <Text color={colors.inkSoft} center>
              Sign in or create an account with the invited email, then you will land back here.
            </Text>
            <Text variant="bodyMedium" color={colors.brand} onPress={() => nav.replace('SignIn')}>
              Sign in
            </Text>
            <Text variant="bodyMedium" color={colors.brand} onPress={() => nav.replace('SignUp')}>
              Create an account
            </Text>
          </View>
        )}
        {error ? (
          <Text variant="meta" color={colors.priorityHigh} center>
            {error}
          </Text>
        ) : null}
        <Button label="Not now" variant="ghost" onPress={() => void onNotNow()} />
      </View>
    </Sheet>
  )
}
