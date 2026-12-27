// Which component renders each route.

import type { ComponentType } from 'react'

import { Account } from '@/screens/Account'
import { Calendars } from '@/screens/Calendars'
import { Connect } from '@/screens/Connect'
import { Goal } from '@/screens/Goal'
import { GoalNew } from '@/screens/GoalNew'
import { Note } from '@/screens/Note'
import { Insights } from '@/screens/Insights'
import { Invite } from '@/screens/Invite'
import { OAuthConsent } from '@/screens/OAuthConsent'
import { OnboardingName } from '@/screens/OnboardingName'
import {
  OnboardingEvening,
  OnboardingMorning,
  OnboardingMorningWhy,
  OnboardingNeedle,
  OnboardingYourDay,
} from '@/screens/OnboardingSteps'
import { Paywall } from '@/screens/Paywall'
import { Home } from '@/screens/Home'
import { MineCompleted } from '@/screens/MineCompleted'
import { SpaceCompleted } from '@/screens/SpaceCompleted'
import { Task } from '@/screens/Task'
import { Project } from '@/screens/Project'
import { Placeholder } from '@/screens/Placeholder'
import { ProSheet } from '@/screens/ProSheet'
import { ResetPassword } from '@/screens/ResetPassword'
import { SignIn } from '@/screens/SignIn'
import { SignUp } from '@/screens/SignUp'
import { SpaceAnalytics } from '@/screens/SpaceAnalytics'
import { SpaceMembers } from '@/screens/SpaceMembers'
import { SpaceNew } from '@/screens/SpaceNew'
import { SpaceSettings } from '@/screens/SpaceSettings'
import { TaskEdit } from '@/screens/TaskEdit'
import { TaskNew } from '@/screens/TaskNew'
import { Welcome } from '@/screens/Welcome'

import type { RouteName } from './routes'

export const screens: Record<RouteName, ComponentType> = {
  Home,
  Welcome,
  SignIn,
  SignUp,
  ResetPassword,
  OnboardingName,
  OnboardingMorningWhy,
  OnboardingMorning,
  OnboardingEvening,
  OnboardingNeedle,
  OnboardingYourDay,
  Insights,
  MineCompleted,
  Task,
  TaskEdit,
  TaskNew,
  Goal,
  GoalNew,
  Note,
  SpaceNew,
  SpaceMembers,
  SpaceSettings,
  SpaceCompleted,
  SpaceAnalytics,
  Project,
  Account,
  Connect,
  Calendars,
  Paywall,
  ProSheet,
  OAuthConsent,
  Invite,
}
