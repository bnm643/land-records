/** Colorado irrigated-parcel source text. */

export function wellIds(props: Record<string, unknown> | null | undefined): string[] {
  const raw = props?.wid
  if (raw == null || raw === '') return []
  return String(raw).split(',').map(item => item.trim()).filter(Boolean)
}

export function placeSourceMessage(input: { state: string; rights: string[]; wells: string[] }): string | null {
  if (input.rights.length || input.wells.length) return null
  if (input.state === 'CO') return 'No source listed in state data'
  return null
}

export const COLORADO_PLACE_OF_USE =
  'Colorado places of use are irrigated land only, from the state irrigated-lands map, not every water right.'
