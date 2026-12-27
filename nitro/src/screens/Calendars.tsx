import { View } from 'nitro-ui-renderer'

import { useGoogleCalendar } from '@/hooks/useGoogleCalendar'
import { usePlannerCalendar } from '@/hooks/usePlannerCalendar'
import { useAuth } from '@/providers/AuthProvider'
import { spacing } from '@/theme/tokens'
import { useColors } from '@/theme/useColors'
import { Button } from '@/ui/Button'
import { Sheet } from '@/ui/Sheet'
import { Switch } from '@/ui/Switch'
import { Text } from '@/ui/Text'

/** Which calendars put meetings in Planner: Google accounts first, this iPhone's calendars as an extra. */
export function Calendars() {
  const colors = useColors()
  const { userId } = useAuth()
  const apple = usePlannerCalendar(userId, '', [])
  const google = useGoogleCalendar()

  return (
    <Sheet title="Calendars">
      <Text color={colors.inkSoft}>Meetings from these calendars sit in Planner as quiet time markers between your actions.</Text>

      <View layout={{ marginTop: spacing.lg, gap: spacing.md }}>
        <Text variant="sectionHeading">Google Calendar</Text>
        {google.supported ? (
          <>
            <Text variant="meta" color={colors.inkFaint}>
              Connect one or more Google accounts, then choose which calendars show.
            </Text>
            {google.accounts.map((account) => (
              <View key={account.id} layout={{ gap: spacing.sm }}>
                <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <Text variant="bodyMedium" layout={{ flex: 1 }} numberOfLines={1}>
                    {account.email}
                  </Text>
                  <Text variant="meta" color={colors.brand} onPress={() => void google.disconnect(account.id)}>
                    Disconnect
                  </Text>
                </View>
                {account.calendars.map((entry) => (
                  <View key={entry.id} layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <Text variant="body" layout={{ flex: 1 }} numberOfLines={1}>
                      {entry.summary}
                    </Text>
                    <Switch
                      value={entry.selected}
                      onValueChange={(next) => {
                        void google.setSelected(account.id, entry.id, next)
                      }}
                    />
                  </View>
                ))}
              </View>
            ))}
            <Button
              label={google.accounts.length === 0 ? 'Connect a Google account' : 'Connect another Google account'}
              variant={google.accounts.length === 0 ? 'primary' : 'secondary'}
              loading={google.busy}
              onPress={() => void google.connect()}
            />
            {google.error ? (
              <Text variant="meta" color={colors.priorityHigh}>
                {google.error}
              </Text>
            ) : null}
          </>
        ) : (
          <Text variant="meta" color={colors.inkFaint}>
            Not available in this build.
          </Text>
        )}
      </View>

      {apple.access !== 'unavailable' ? (
        <View layout={{ marginTop: spacing.xl, gap: spacing.md }}>
          <Text variant="sectionHeading">Apple Calendar</Text>
          <View layout={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View layout={{ flex: 1, gap: 2 }}>
              <Text variant="bodyMedium">Calendars on this iPhone</Text>
              <Text variant="meta" color={colors.inkFaint}>
                {apple.access === 'denied'
                  ? 'Calendar access is off. Turn it on in iOS Settings to use these calendars.'
                  : 'Includes iCloud and any accounts added in iOS Settings.'}
              </Text>
            </View>
            <Switch
              value={apple.enabled && apple.access === 'authorized'}
              onValueChange={(next) => {
                void apple.setCalendarEnabled(next)
              }}
            />
          </View>
        </View>
      ) : null}
    </Sheet>
  )
}
