/** Sidebar group open state. Groups start collapsed and change only when the user toggles them. */

export function sidebarGroupShouldOpen(groupId: string, remembered: ReadonlyMap<string, boolean>): boolean {
  return remembered.get(groupId) === true
}

export function rememberSidebarGroup(groupId: string, open: boolean, remembered: Map<string, boolean>): void {
  if (!groupId) return
  remembered.set(groupId, open)
}

export function snapshotSidebarGroups(
  groups: Iterable<{ id: string; open: boolean }>,
  remembered: Map<string, boolean>,
): void {
  for (const group of groups) rememberSidebarGroup(group.id, group.open, remembered)
}
