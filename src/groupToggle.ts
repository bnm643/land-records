/** One checkbox that turns every layer in a group on or off.
 * Water, hunting, and terrain are lists of independent layers, so each gets one.
 * Sage-grouse habitat and winter range sit in the hunting group.
 */

export const MASTER_GROUPS = ['water', 'hunting', 'terrain'] as const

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

/** Write the group checkbox from its children. An unchecked group stays unchecked. */
export function applyGroupCheck(box: { checked: boolean; indeterminate: boolean }, checks: boolean[]): void {
  const view = groupCheckDom(groupCheckState(checks))
  box.checked = view.checked
  box.indeterminate = view.indeterminate
}
