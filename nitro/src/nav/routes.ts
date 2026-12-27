// Every screen in the app and the parameters it takes.
//
// The Expo app used file-based routes and string hrefs (`/task/123`). NitroUI
// has no file router, so routes are named here and navigated to by name. The
// `href` patterns let links and logic that still produce paths (invites,
// OAuth consent, deep links) reach the same screens.

export type Routes = {
  Home: undefined
  Welcome: undefined
  SignIn: undefined
  SignUp: undefined
  ResetPassword: undefined
  OnboardingName: undefined
  OnboardingMorningWhy: undefined
  OnboardingMorning: undefined
  OnboardingEvening: undefined
  OnboardingNeedle: undefined
  OnboardingYourDay: undefined
  Insights: undefined
  MineCompleted: undefined
  Task: { id: string }
  TaskEdit: { id: string }
  TaskNew:
    | {
        spaceId?: string
        projectId?: string
        text?: string
        inboxId?: string
        goalId?: string
        addToDay?: string
      }
    | undefined
  Goal: { id: string }
  GoalNew: undefined
  Note: { id: string }
  SpaceNew: undefined
  SpaceMembers: { id: string }
  SpaceSettings: { id: string }
  SpaceCompleted: { id: string }
  SpaceAnalytics: { id: string }
  Project: { id: string; projectId: string }
  Account: undefined
  Connect: undefined
  Calendars: undefined
  Paywall: undefined
  ProSheet: { title?: string; body?: string } | undefined
  OAuthConsent: { authorization_id?: string } | undefined
  Invite: { token: string }
}

export type RouteName = keyof Routes

/** Routes presented as a sheet over the screen below, rather than pushed. */
export const sheetRoutes: ReadonlySet<RouteName> = new Set([
  'TaskNew',
  'TaskEdit',
  'GoalNew',
  'SpaceNew',
  'SpaceMembers',
  'SpaceSettings',
  'Account',
  'Connect',
  'Calendars',
  'Paywall',
  'ProSheet',
  'Invite',
])

/** Path patterns from the Expo app, mapped to routes. `:name` captures a segment. */
const hrefPatterns: [pattern: string, route: RouteName][] = [
  ['/', 'Home'],
  ['/welcome', 'Welcome'],
  ['/sign-in', 'SignIn'],
  ['/sign-up', 'SignUp'],
  ['/reset-password', 'ResetPassword'],
  ['/name', 'OnboardingName'],
  ['/morning-why', 'OnboardingMorningWhy'],
  ['/morning', 'OnboardingMorning'],
  ['/evening', 'OnboardingEvening'],
  ['/needle', 'OnboardingNeedle'],
  ['/your-day', 'OnboardingYourDay'],
  ['/insights', 'Insights'],
  ['/mine/completed', 'MineCompleted'],
  ['/task-new', 'TaskNew'],
  ['/task/:id', 'Task'],
  ['/task/:id/edit', 'TaskEdit'],
  ['/goal-new', 'GoalNew'],
  ['/goal/:id', 'Goal'],
  ['/note/:id', 'Note'],
  ['/space-new', 'SpaceNew'],
  ['/space/:id/members', 'SpaceMembers'],
  ['/space/:id/settings', 'SpaceSettings'],
  ['/space/:id/completed', 'SpaceCompleted'],
  ['/space/:id/analytics', 'SpaceAnalytics'],
  ['/space/:id/project/:projectId', 'Project'],
  ['/account', 'Account'],
  ['/connect', 'Connect'],
  ['/calendars', 'Calendars'],
  ['/paywall', 'Paywall'],
  ['/pro-sheet', 'ProSheet'],
  ['/oauth/consent', 'OAuthConsent'],
  ['/invite/:token', 'Invite'],
]

export type ResolvedHref = { name: RouteName; params: Record<string, string> | undefined }

/**
 * Resolves a path such as `/task/42` or `/(auth)/sign-in?x=1` to a route.
 * Expo group segments like `(auth)` are ignored. Returns null for no match.
 */
export function resolveHref(href: string): ResolvedHref | null {
  const [path = '', query = ''] = href.split('?')
  const segments = path.split('/').filter((segment) => segment !== '' && !/^\(.*\)$/.test(segment))

  for (const [pattern, name] of hrefPatterns) {
    const parts = pattern.split('/').filter((part) => part !== '')
    if (parts.length !== segments.length) continue
    const params: Record<string, string> = {}
    let matched = true
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index] as string
      const segment = segments[index] as string
      if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(segment)
      else if (part !== segment) {
        matched = false
        break
      }
    }
    if (!matched) continue
    for (const [key, value] of new URLSearchParams(query)) params[key] = value
    return { name, params: Object.keys(params).length > 0 ? params : undefined }
  }
  return null
}
