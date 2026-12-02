// Phase 0 feasibility spike. Throwaway: replaced by the real app shell.
//
// One screen that exercises everything the port depends on, using Trove's own
// logic from src/core rather than stand-ins.

import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Crypto } from 'app-crypto'
import { MMKV } from 'nitro-mmkv'
import { createStackNavigator, NavigationContainer, useNavigation } from 'nitro-ui-navigation'
import {
  AnimationCurve,
  createListDataSource,
  List,
  LongPressGestureRecognizer,
  GestureRecognizerState,
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text,
  TextInput,
  useKeyboardInset,
  useSafeAreaInsets,
  View,
  type FontAsset,
  type ListRenderers,
} from 'nitro-ui-renderer'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { useSpaces } from '@/data/spaces'
import { queryClient } from '@/lib/queryClient'
import { supabase } from '@/lib/supabase'
import { AuthProvider, useAuth } from '@/providers/AuthProvider'
import { colors } from '@/theme/tokens'

import fraunces from '../assets/fonts/Fraunces_600SemiBold.ttf'
import hanken from '../assets/fonts/HankenGrotesk_400Regular.ttf'
import hankenSemiBold from '../assets/fonts/HankenGrotesk_600SemiBold.ttf'
import ionicons from '../assets/fonts/Ionicons.ttf'
import glyphs from '../ui/ionicons.json'

const Stack = createStackNavigator()

type Check = { name: string; ok: boolean; detail: string }

function hex(buffer: ArrayBuffer): string {
  let output = ''
  for (const byte of new Uint8Array(buffer)) output += byte.toString(16).padStart(2, '0')
  return output
}

/** Checks that need no network. */
function localChecks(): Check[] {
  const checks: Check[] = []

  const uuid = Crypto.randomUUID()
  checks.push({
    name: 'native module: randomUUID',
    ok: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uuid),
    detail: uuid,
  })

  const digest = hex(Crypto.sha256(new TextEncoder().encode('abc').slice().buffer))
  checks.push({
    name: 'native module: sha256("abc")',
    ok: digest === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    detail: digest.slice(0, 16) + '…',
  })

  const random = new Uint8Array(Crypto.getRandomBytes(16))
  checks.push({
    name: 'native module: getRandomBytes(16)',
    ok: random.length === 16 && random.some((byte) => byte !== 0),
    detail: `${random.length} bytes`,
  })

  const store = new MMKV({ id: 'spike' })
  const launches = (store.getNumber('launches') ?? 0) + 1
  store.set('launches', launches)
  checks.push({
    name: 'mmkv: persisted launch counter',
    ok: store.getNumber('launches') === launches,
    detail: `launch #${launches}`,
  })

  const windowDefined = typeof (globalThis as { window?: unknown }).window !== 'undefined'
  checks.push({ name: 'globals: window shim', ok: windowDefined, detail: String(windowDefined) })

  return checks
}

/** Checks that round-trip to Trove's real Supabase project, signed out. */
async function networkChecks(): Promise<Check[]> {
  const checks: Check[] = []

  // A wrong password must come back as Supabase's own error, which proves the
  // request, response and JSON decoding all work.
  const signIn = await supabase.auth.signInWithPassword({
    email: 'nitro-spike@example.invalid',
    password: 'not-a-real-password',
  })
  checks.push({
    name: 'supabase auth: rejects bad credentials',
    ok: signIn.error?.message === 'Invalid login credentials',
    detail: signIn.error?.message ?? 'no error returned',
  })

  // Signed out, Postgres either returns rows or refuses the table. Both are
  // real answers from the database, which is what this check is about.
  const spaces = await supabase.from('spaces').select('id').limit(1)
  const refused = spaces.error?.code === '42501'
  checks.push({
    name: 'supabase postgrest: database answers',
    ok: refused || (spaces.error === null && Array.isArray(spaces.data)),
    detail: refused
      ? `signed-out read refused (${spaces.error?.code}), as expected`
      : (spaces.error?.message ?? `${spaces.data?.length ?? 0} rows, status ${spaces.status}`),
  })

  return checks
}

function Pressable(props: { onPress: () => void; children: ReactNode; background: string }) {
  const { onPress, children, background } = props
  const onPressRef = useRef(onPress)
  onPressRef.current = onPress

  const recognizers = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = () => onPressRef.current()
    // A zero-duration long press reports touch down and up, for pressed state.
    const press = new LongPressGestureRecognizer()
    press.minimumPressDuration = 0
    press.onLongPress = (recognizer, view) => {
      const down = recognizer.state === GestureRecognizerState.Began
      const up =
        recognizer.state === GestureRecognizerState.Ended ||
        recognizer.state === GestureRecognizerState.Cancelled ||
        recognizer.state === GestureRecognizerState.Failed
      if (!down && !up) return
      view
        .animate(0.12, AnimationCurve.EaseOut, () => {
          view.opacity = down ? 0.6 : 1
        })
        .startAnimation()
    }
    return [tap, press]
  }, [])

  return (
    <View
      gestureRecognizers={recognizers}
      layout={{ paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', marginTop: 12 }}
      style={{ background, cornerRadius: 12 }}
    >
      {children}
    </View>
  )
}

function Icon(props: { name: keyof typeof glyphs; size: number; color: string }) {
  return (
    <Text font={ionicons as FontAsset} fontSize={props.size} color={props.color}>
      {String.fromCodePoint(glyphs[props.name])}
    </Text>
  )
}

function Row(props: { check: Check }) {
  const { check } = props
  return (
    <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
      <Icon
        name={check.ok ? 'checkmark-circle' : 'close-circle'}
        size={20}
        color={check.ok ? colors.brand : colors.priorityHigh}
      />
      <View layout={{ flex: 1 }}>
        <Text font={hankenSemiBold} fontSize={14} color={colors.ink}>
          {check.name}
        </Text>
        <Text font={hanken} fontSize={12} color={colors.inkSoft}>
          {check.detail}
        </Text>
      </View>
    </View>
  )
}

function SignedInPanel() {
  const { session, signOut } = useAuth()
  // Trove's real hook, unmodified, from the mirrored src/data.
  const spaces = useSpaces()
  if (!session) return null
  return (
    <View layout={{ marginTop: 16 }}>
      <Row
        check={{
          name: 'real data hook: useSpaces()',
          ok: spaces.isSuccess,
          detail: spaces.isSuccess
            ? `${spaces.data.length} spaces for ${session.user.email ?? 'anonymous user'}`
            : (spaces.error?.message ?? spaces.status),
        }}
      />
      <Pressable onPress={() => void signOut()} background={colors.surfaceAlt}>
        <Text font={hankenSemiBold} color={colors.ink}>Sign out</Text>
      </Pressable>
    </View>
  )
}

function SignInForm() {
  const { session } = useAuth()
  const email = useRef('')
  const password = useRef('')
  const [message, setMessage] = useState('')
  if (session) return null

  const submit = async () => {
    setMessage('Signing in…')
    const { error } = await supabase.auth.signInWithPassword({
      email: email.current.trim(),
      password: password.current,
    })
    setMessage(error ? error.message : 'Signed in')
  }

  const field = { height: 44, paddingHorizontal: 12, marginTop: 8, borderWidth: 1 } as const
  const fieldStyle = { background: colors.surface, borderColor: colors.hairline, cornerRadius: 10 }
  return (
    <View layout={{ marginTop: 16 }}>
      <Text font={fraunces} fontSize={19} color={colors.ink}>Sign in</Text>
      <TextInput
        defaultValue=""
        placeholder="Email"
        layout={field}
        style={fieldStyle}
        onTextChanged={(change) => {
          email.current = change.text
        }}
      />
      <TextInput
        defaultValue=""
        placeholder="Password"
        layout={field}
        style={fieldStyle}
        onTextChanged={(change) => {
          password.current = change.text
        }}
      />
      <Pressable onPress={() => void submit()} background={colors.brand}>
        <Text font={hankenSemiBold} color={colors.onBrand}>Sign in</Text>
      </Pressable>
      <Text font={hanken} fontSize={13} color={colors.inkSoft} layout={{ marginTop: 8 }}>{message}</Text>
    </View>
  )
}

function ChecksScreen() {
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboardInset()
  const navigation = useNavigation()
  const { initializing, session } = useAuth()
  const local = useMemo(localChecks, [])

  const network = useQuery({ queryKey: ['spike', 'network'], queryFn: networkChecks })

  // A query on an interval only refetches if TanStack Query is running in
  // client mode, which is what the window shim is for.
  const ticks = useRef(0)
  const interval = useQuery({
    queryKey: ['spike', 'interval'],
    queryFn: () => {
      ticks.current += 1
      return ticks.current
    },
    refetchInterval: 1000,
  })

  const checks: Check[] = [
    ...local,
    ...(network.data ?? [
      { name: 'supabase: network checks', ok: false, detail: network.error?.message ?? network.status },
    ]),
    {
      name: 'tanstack query: interval refetch',
      ok: (interval.data ?? 0) >= 3,
      detail: `${interval.data ?? 0} fetches`,
    },
    {
      name: 'auth provider: session restore',
      ok: !initializing,
      detail: initializing ? 'initializing' : session ? `restored ${session.user.id.slice(0, 8)}…` : 'signed out',
    },
  ]

  useEffect(() => {
    // Read back through the device log, since there is no JS debugger.
    console.log('[spike]', JSON.stringify(checks))
  })

  return (
    <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
      <ScrollView>
        <ScrollViewContent
          layout={{
            paddingTop: insets.top + 16,
            paddingBottom: insets.bottom + keyboard + 24,
            paddingHorizontal: 20,
          }}
        >
          <Text font={fraunces} fontSize={25} lineHeight={30} color={colors.ink}>
            Trove on NitroUI
          </Text>
          <Text font={hanken} fontSize={13} color={colors.inkFaint} layout={{ marginBottom: 12 }}>
            {`Phase 0 spike · ${checks.filter((check) => check.ok).length}/${checks.length} passing`}
          </Text>
          {checks.map((check) => (
            <Row key={check.name} check={check} />
          ))}
          <SignedInPanel />
          <SignInForm />
          <Pressable onPress={() => navigation.navigate('List' as never)} background={colors.brandSoft}>
            <Text font={hankenSemiBold} color={colors.brandDeep}>Open 500-row list</Text>
          </Pressable>
          <Pressable onPress={() => navigation.navigate('Sheet' as never)} background={colors.brandSoft}>
            <Text font={hankenSemiBold} color={colors.brandDeep}>Open modal sheet</Text>
          </Pressable>
        </ScrollViewContent>
      </ScrollView>
    </View>
  )
}

type Rows = { task: { title: string; space: string; done: boolean } }

const renderers: ListRenderers<Rows> = {
  task: ({ item }) => (
    <View
      layout={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 20 }}
    >
      <Icon
        name={item.data.done ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={item.data.done ? colors.brand : colors.inkFaint}
      />
      <View layout={{ flex: 1 }}>
        <Text font={hankenSemiBold} fontSize={15.5} lineHeight={21} color={colors.ink} numberOfLines={1}>
          {item.data.title}
        </Text>
        <Text font={hanken} fontSize={13} lineHeight={17} color={colors.inkSoft}>
          {item.data.space}
        </Text>
      </View>
    </View>
  ),
}

function ListScreen() {
  const insets = useSafeAreaInsets()
  const source = useMemo(() => {
    const dataSource = createListDataSource<Rows>()
    dataSource.replaceData(
      Array.from({ length: 500 }, (_, index) => ({
        type: 'task' as const,
        key: String(index),
        data: {
          title: `Task ${index + 1}: water the plants on the balcony`,
          space: index % 3 === 0 ? 'Home' : index % 3 === 1 ? 'Work' : 'Family',
          done: index % 4 === 0,
        },
      })),
    )
    return dataSource
  }, [])
  useEffect(() => () => source.release(), [source])
  return (
    <View layout={{ flex: 1 }} style={{ background: colors.paper }}>
      <List
        dataSource={source}
        renderers={renderers}
        estimatedItemSize={62}
        contentPadding={{ bottom: insets.bottom + 16 }}
        layout={{ flex: 1 }}
      />
    </View>
  )
}

function SheetScreen() {
  const navigation = useNavigation()
  return (
    <View layout={{ flex: 1, padding: 24 }} style={{ background: colors.surface }}>
      <Text font={fraunces} fontSize={19} color={colors.ink}>A native sheet</Text>
      <Text font={hanken} color={colors.inkSoft} layout={{ marginTop: 8 }}>
        Trove's modal routes become sheets like this one.
      </Text>
      <Pressable onPress={() => navigation.goBack()} background={colors.brand}>
        <Text font={hankenSemiBold} color={colors.onBrand}>Done</Text>
      </Pressable>
    </View>
  )
}

export function SpikeApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <NavigationContainer>
          <Stack.Navigator>
            <Stack.Screen name="Checks" component={ChecksScreen} options={{ headerShown: false }} />
            <Stack.Screen name="List" component={ListScreen} options={{ title: '500 tasks' }} />
            <Stack.Screen
              name="Sheet"
              component={SheetScreen}
              options={{
                headerShown: false,
                presentation: 'modal',
                sheetAllowedDetents: [0.4, 1],
                sheetGrabberVisible: true,
                sheetCornerRadius: 24,
              }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </AuthProvider>
    </QueryClientProvider>
  )
}
