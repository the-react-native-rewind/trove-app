// Ported from src/app/connect.tsx.
//
// Changed for NitroUI:
// - The server URL is plain text: NitroUI text cannot be made selectable. The
//   copy button beside it is unchanged.
// - The new token is shown in a read-only `Input` so it can still be selected
//   by hand. Inputs take no text colour or font, and there is no
//   select-all-on-focus, so it renders in the system input style.
// - Each row's top border is a `Divider` (no per-side borders).
// - Dates are written out by hand ("2 Dec 2026") rather than with
//   `toLocaleDateString`, whose options cannot be relied on in Hermes.
// - The server URL override comes from the generated env file, as
//   `process.env` is not populated in a NitroUI bundle.

import { View } from 'nitro-ui-renderer'
import { useState } from 'react'

import { useApiTokens, useCreateApiToken, useRevokeApiToken } from '@/data/apiTokens'
import { useOAuthGrants, useRevokeOAuthGrant } from '@/data/oauthGrants'
import { usePro } from '@/data/pro'
import { env } from '@/env.generated'
import { ProSheet } from '@/features/ProSheet'
import { confirmDialog } from '@/lib/dialog'
import { describeScope } from '@/lib/oauthScopes'
import { copyText } from '@/platform/clipboard'
import { radii, spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Divider } from '@/ui/Divider'
import { Input } from '@/ui/Input'
import { Pressable } from '@/ui/Pressable'
import { Sheet } from '@/ui/Sheet'
import { Text } from '@/ui/Text'
import { TextField } from '@/ui/TextField'

const MCP_URL = (env.EXPO_PUBLIC_MCP_RESOURCE_URL ?? 'https://mcp.troving.app/mcp').replace(/\/$/, '')

export function Connect() {
  const colors = useColors()
  const tokens = useApiTokens()
  const createToken = useCreateApiToken()
  const revokeToken = useRevokeApiToken()
  const grants = useOAuthGrants()
  const revokeGrant = useRevokeOAuthGrant()
  const [name, setName] = useState('')
  const [revealed, setRevealed] = useState<string | null>(null)
  const [copied, setCopied] = useState<'token' | 'url' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { isPro, isLoading: proLoading } = usePro()

  async function onCreate() {
    setError(null)
    setCopied(null)
    try {
      const token = await createToken.mutateAsync(name)
      setRevealed(token)
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create that token.')
    }
  }

  function onCopy(value: string, which: 'token' | 'url') {
    copyText(value)
    setCopied(which)
  }

  async function onRevokeGrant(clientId: string, clientName: string) {
    const confirmed = await confirmDialog({
      title: `Disconnect ${clientName}?`,
      message: 'That assistant loses access until you approve it again. Personal tokens are not affected.',
      confirmLabel: 'Disconnect',
      cancelLabel: 'Keep',
      destructive: true,
    })
    if (!confirmed) return
    try {
      await revokeGrant.mutateAsync(clientId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not disconnect that app.')
    }
  }

  async function onRevoke(id: string, tokenName: string) {
    const confirmed = await confirmDialog({
      title: `Revoke ${tokenName}?`,
      message: 'Apps using this token will stop working immediately. This cannot be undone.',
      confirmLabel: 'Revoke',
      cancelLabel: 'Keep',
      destructive: true,
    })
    if (!confirmed) return
    try {
      await revokeToken.mutateAsync(id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke that token.')
    }
  }

  if (!proLoading && !isPro) {
    return (
      <ProSheet
        title="Agents, where they earn a place"
        body="Hand a line to Claude, ChatGPT or Cursor — after you and your people. Connecting an assistant is part of Trove Pro."
      />
    )
  }

  return (
    <Sheet title="Connect an AI assistant">
      <Text color={colors.inkSoft}>
        A personal access token lets Claude, Cursor, ChatGPT, or another assistant create and manage tasks in your
        circles. It can do anything you can do in Trove, and nothing more.
      </Text>

      <View layout={{ gap: spacing.sm }}>
        <Text variant="label" color={colors.inkSoft}>
          Server URL
        </Text>
        <Text variant="meta" color={colors.ink}>
          {MCP_URL}
        </Text>
        <Button
          label={copied === 'url' ? 'Copied' : 'Copy server URL'}
          variant="secondary"
          size="md"
          onPress={() => onCopy(MCP_URL, 'url')}
        />
      </View>

      <TextField
        label="Token name"
        value={name}
        onChangeText={setName}
        placeholder="Claude on my laptop"
        helper="Only you can see tokens you create."
      />
      {error ? (
        <Text variant="meta" color={colors.priorityHigh}>
          {error}
        </Text>
      ) : null}
      <Button label="Create token" onPress={() => void onCreate()} loading={createToken.isPending} />

      {revealed ? (
        <View layout={{ gap: spacing.sm, padding: spacing.lg }} style={{ background: colors.brandSoft, cornerRadius: radii.card }}>
          <Text variant="cardTitle">Copy this token now</Text>
          <Text variant="meta" color={colors.inkSoft}>
            Trove stores only a hash, so this is the only time it can be shown.
          </Text>
          <Input
            value={revealed}
            onChangeText={() => {}}
            editable={false}
            multiline
            layout={{ height: 72 }}
          />
          <Button
            label={copied === 'token' ? 'Copied' : 'Copy token'}
            variant="secondary"
            onPress={() => onCopy(revealed, 'token')}
          />
        </View>
      ) : null}

      <View layout={{ gap: spacing.md, marginTop: spacing.md }}>
        <Text variant="sectionHeading">Connected apps</Text>
        <Text color={colors.inkSoft}>
          Assistants you approve with OAuth show up here. Revoking one signs that assistant out. A personal token is separate.
        </Text>
        {grants.isLoading ? (
          <Text variant="meta" color={colors.inkFaint}>
            Loading…
          </Text>
        ) : null}
        {grants.isError ? (
          <Text variant="meta" color={colors.inkFaint}>
            Connected apps appear after OAuth sign-in is turned on. Personal tokens still work.
          </Text>
        ) : null}
        {!grants.isLoading && !grants.isError && (grants.data ?? []).length === 0 ? (
          <Text color={colors.inkFaint}>No connected apps yet.</Text>
        ) : null}
        {(grants.data ?? []).map((grant) => (
          <Row
            key={grant.client.id}
            title={grant.client.name || 'Assistant'}
            detail={`${grant.scopes.map((scope) => describeScope(scope)).join(' · ') || 'Signed in as you'}${
              grant.granted_at ? ` · since ${formatWhen(grant.granted_at)}` : ''
            }`}
            onRevoke={() => void onRevokeGrant(grant.client.id, grant.client.name || 'this app')}
          />
        ))}
      </View>

      <View layout={{ gap: spacing.md, marginTop: spacing.md }}>
        <Text variant="sectionHeading">API tokens</Text>
        {tokens.isLoading ? (
          <Text variant="meta" color={colors.inkFaint}>
            Loading…
          </Text>
        ) : null}
        {(tokens.data ?? []).length === 0 && !tokens.isLoading ? (
          <Text color={colors.inkFaint}>No active tokens yet.</Text>
        ) : null}
        {(tokens.data ?? []).map((token) => (
          <Row
            key={token.id}
            title={token.name}
            detail={`${token.token_prefix}… · created ${formatWhen(token.created_at)}${
              token.last_used_at ? ` · used ${formatWhen(token.last_used_at)}` : ' · not used yet'
            }`}
            onRevoke={() => void onRevoke(token.id, token.name)}
          />
        ))}
      </View>
    </Sheet>
  )
}

/** One connected app or token: a hairline above, its name and detail, and Revoke. */
function Row({ title, detail, onRevoke }: { title: string; detail: string; onRevoke: () => void }) {
  const colors = useColors()
  return (
    <View>
      <Divider />
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm }}>
        <View layout={{ flex: 1, gap: 2 }}>
          <Text variant="bodyMedium">{title}</Text>
          <Text variant="meta" color={colors.inkFaint}>
            {detail}
          </Text>
        </View>
        <Pressable onPress={onRevoke} layout={{ paddingVertical: spacing.sm, paddingHorizontal: spacing.sm }}>
          <Text variant="meta" color={colors.priorityHigh}>
            Revoke
          </Text>
        </Pressable>
      </View>
    </View>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}
