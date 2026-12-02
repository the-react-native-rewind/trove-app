// Which component renders each route.

import type { ComponentType } from 'react'

import { Placeholder } from '@/screens/Placeholder'
import { SignIn } from '@/screens/SignIn'
import { Welcome } from '@/screens/Welcome'

import type { RouteName } from './routes'

export const screens: Record<RouteName, ComponentType> = {
  Home: Placeholder,
  Welcome,
  SignIn,
  SignUp: Placeholder,
  ResetPassword: Placeholder,
  OnboardingName: Placeholder,
  OnboardingCapture: Placeholder,
  OnboardingReview: Placeholder,
  Insights: Placeholder,
  MineCompleted: Placeholder,
  Task: Placeholder,
  TaskEdit: Placeholder,
  TaskNew: Placeholder,
  Goal: Placeholder,
  GoalNew: Placeholder,
  SpaceNew: Placeholder,
  SpaceMembers: Placeholder,
  SpaceSettings: Placeholder,
  SpaceCompleted: Placeholder,
  SpaceAnalytics: Placeholder,
  Project: Placeholder,
  Account: Placeholder,
  Connect: Placeholder,
  Paywall: Placeholder,
  ProSheet: Placeholder,
  OAuthConsent: Placeholder,
  Invite: Placeholder,
}
