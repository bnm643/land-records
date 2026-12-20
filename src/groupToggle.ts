/** One checkbox that turns every layer in a group on or off.
 * Each sidebar group that lists independent layers gets the same control.
 * Imagery is a slot for the basemap and year slider; its terrain overlays
 * keep their own master. Sage-grouse habitat and winter range sit in hunting.
 */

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

/** Imagery holds the basemap and year slider; terrain overlays keep their own master. */
export function groupHasMasterToggle(groupId: string): boolean {
  return groupId !== 'imagery'
}

export function groupActiveCount(checked: readonly boolean[]): { on: number; total: number } {
  let on = 0
  for (const item of checked) if (item) on += 1
  return { on, total: checked.length }
}

export function formatGroupCount(on: number, total: number): string {
  return `${on}/${total}`
}

/** Native group checkbox: mixed or empty turns every layer on; a fully checked group turns them off. */
export function nextGroupChecks(checked: readonly boolean[]): boolean[] {
  const turnOn = groupCheckState([...checked]) !== 'on'
  return checked.map(() => turnOn)
}
