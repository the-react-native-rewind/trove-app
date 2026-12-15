// Ported from src/components/InboxSection.tsx.
//
// Each row fades in as the section opens, through the kit's FadeIn.
//
// Dropped: the accessibility props, and `hitSlop` (the icon buttons already
// have a 36 by 44 hit area).

import { View } from 'nitro-ui-renderer'
import { useState, type ReactNode } from 'react'

import { useAddInboxItem, useDismissInboxItem, useInbox, useSendInboxItemToToday } from '@/data/inbox'
import { hapticLight, hapticMedium } from '@/lib/haptics'
import { sourceLabel, type InboxItem } from '@/lib/inbox'
import { useNav } from '@/nav/navigation'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Divider } from '@/ui/Divider'
import { FadeIn } from '@/ui/FadeIn'
import { Icon, type IconName } from '@/ui/Icon'
import { Pressable } from '@/ui/Pressable'
import { Text } from '@/ui/Text'
import { Toast } from '@/ui/toast'

import { InlineAddRow } from './InlineAddRow'

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'Something went wrong. Try again.'
}

/**
 * The Inbox, embedded at the top of today. Step zero of the day: process what's
 * arrived, then work your plan below it. Styled to sit in the Today list, not as
 * a separate card — flat rows, hairline dividers, the same plain icon buttons.
 *
 * Collapsed by default and only rendered when something is waiting. Triage only:
 * send a line to Trove as an action, or dismiss it. No completing here.
 */
export function InboxSection() {
  const colors = useColors()
  const nav = useNav()
  const { data: items = [] } = useInbox()
  const dismiss = useDismissInboxItem()
  const sendToToday = useSendInboxItemToToday()
  const addItem = useAddInboxItem()
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)

  if (items.length === 0) return null

  function addToInbox(text: string) {
    addItem.mutate(text, {
      onError: (error) => Toast.show({ type: 'error', text1: 'Couldn’t add to inbox', text2: messageOf(error) }),
    })
  }

  function accept(item: InboxItem) {
    hapticMedium()
    nav.push('TaskNew', { inboxId: item.id, text: item.text })
  }

  function decline(item: InboxItem) {
    hapticLight()
    dismiss.mutate(item.id, {
      onError: (error) => Toast.show({ type: 'error', text1: 'Couldn’t dismiss that', text2: messageOf(error) }),
    })
  }

  function addToToday(item: InboxItem) {
    hapticMedium()
    sendToToday.mutate(item, {
      onError: (error) => Toast.show({ type: 'error', text1: 'Couldn’t add to today', text2: messageOf(error) }),
    })
  }

  return (
    <View>
      <Pressable
        onPress={() => {
          hapticLight()
          setOpen((value) => !value)
        }}
        layout={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.sm }}
      >
        <Gutter>
          <Icon name={open ? 'chevron-down' : 'chevron-forward'} size={18} color={colors.inkFaint} />
        </Gutter>
        <Text variant="label" color={colors.inkFaint} layout={{ flex: 1 }}>
          Inbox
        </Text>
        <Text variant="meta" color={colors.inkFaint} layout={{ paddingHorizontal: spacing.md }}>
          {items.length}
        </Text>
      </Pressable>

      {open
        ? items.map((item) => {
            const tag = sourceLabel(item.source)
            return (
              // Mirrors Today's line rows: flat, hairline divider, 44pt left
              // gutter so text lines up with the day's lines, and plain icon
              // buttons (no fills).
              <FadeIn key={item.id} duration={160}>
                <View style={{ background: colors.paper }}>
                  <View layout={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.sm }}>
                    <Gutter />
                    <View layout={{ flex: 1, paddingVertical: spacing.sm, gap: 2 }}>
                      <Text variant="body" color={colors.ink} numberOfLines={3}>
                        {item.text}
                      </Text>
                      {tag ? (
                        <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                          <Icon name="sparkles-outline" size={12} color={colors.inkFaint} />
                          <Text variant="meta" color={colors.inkFaint} numberOfLines={1} layout={{ flexShrink: 1 }}>
                            {tag}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <IconButton icon="arrow-down" onPress={() => addToToday(item)} />
                    {/* Same + as the day's lines use to become an action. */}
                    <IconButton icon="add-circle-outline" onPress={() => accept(item)} />
                    <IconButton icon="close" onPress={() => decline(item)} />
                  </View>
                  <Divider />
                </View>
              </FadeIn>
            )
          })
        : null}

      {open ? (
        <InlineAddRow
          placeholder="Park a thought"
          label="Add to inbox"
          open={adding}
          onOpenChange={setAdding}
          onSubmit={addToInbox}
        />
      ) : null}
    </View>
  )
}

function Gutter({ children }: { children?: ReactNode }) {
  return <View layout={{ width: 44, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
}

function IconButton({ icon, onPress }: { icon: IconName; onPress: () => void }) {
  const colors = useColors()
  return (
    <Pressable onPress={onPress} layout={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={18} color={colors.inkFaint} />
    </Pressable>
  )
}
