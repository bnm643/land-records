/** One checkbox that turns every layer in a group on or off.
 * Water, hunting, terrain, sage-grouse, and winter range are lists of
 * independent layers, so each gets one.
 */

export const MASTER_GROUPS = ['water', 'hunting', 'terrain', 'sage-grouse', 'winter-range'] as const

export type GroupCheck = 'on' | 'off' | 'mixed'

export function groupCheckState(checked: boolean[]): GroupCheck {
  if (!checked.length || checked.every(item => !item)) return 'off'
  if (checked.every(Boolean)) return 'on'
  return 'mixed'
}

/** Native checkboxes expose a mixed group with the indeterminate property, not a third value. */
export function groupCheckDom(state: GroupCheck): { checked: boolean; indeterminate: boolean } {
  if (state === 'on') return { checked: true, indeterminate: false }
  if (state === 'mixed') return { checked: false, indeterminate: true }
  return { checked: false, indeterminate: false }
}
