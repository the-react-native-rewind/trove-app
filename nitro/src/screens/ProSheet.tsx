// Ported from src/app/pro-sheet.tsx.

import { ProSheet as ProSheetContent } from '@/features/ProSheet'
import { useParams } from '@/nav/navigation'

/**
 * Route wrapper so screens that aren't themselves sheets (the Today tab) can
 * present the Pro sheet: nav.push('ProSheet', { title, body }).
 */
export function ProSheet() {
  const { title, body } = useParams<'ProSheet'>()
  return <ProSheetContent title={title ?? 'Trove Pro'} body={body ?? 'This is part of Trove Pro.'} />
}
