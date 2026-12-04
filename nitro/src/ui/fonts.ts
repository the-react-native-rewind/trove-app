// Trove's typefaces. Each import is one exact face; NitroUI has no font-family
// strings or automatic weight matching.

import type { FontAsset } from 'nitro-ui-renderer'

import fraunces400 from '@/assets/fonts/Fraunces_400Regular.ttf'
import fraunces500 from '@/assets/fonts/Fraunces_500Medium.ttf'
import fraunces600 from '@/assets/fonts/Fraunces_600SemiBold.ttf'
import fraunces700 from '@/assets/fonts/Fraunces_700Bold.ttf'
import hanken400 from '@/assets/fonts/HankenGrotesk_400Regular.ttf'
import hanken500 from '@/assets/fonts/HankenGrotesk_500Medium.ttf'
import hanken600 from '@/assets/fonts/HankenGrotesk_600SemiBold.ttf'
import hanken700 from '@/assets/fonts/HankenGrotesk_700Bold.ttf'
import ioniconsFont from '@/assets/fonts/Ionicons.ttf'
import { fonts } from '@/theme/tokens'

/** A family name from `fonts` in the theme tokens, such as `Fraunces_600SemiBold`. */
export type FontName = (typeof fonts)[keyof typeof fonts]

export const fontAssets: Record<FontName, FontAsset> = {
  Fraunces_400Regular: fraunces400,
  Fraunces_500Medium: fraunces500,
  Fraunces_600SemiBold: fraunces600,
  Fraunces_700Bold: fraunces700,
  HankenGrotesk_400Regular: hanken400,
  HankenGrotesk_500Medium: hanken500,
  HankenGrotesk_600SemiBold: hanken600,
  HankenGrotesk_700Bold: hanken700,
}

export const ionicons: FontAsset = ioniconsFont
