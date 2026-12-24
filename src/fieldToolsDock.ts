/** Bottom-left Field tools dock on the map viewport. */

export function fieldToolsBadgeText(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return ''
  return String(Math.floor(count))
}

export function isFieldToolsDockOpen(root: ParentNode = document): boolean {
  const panel = root.querySelector<HTMLElement>('#field-tools')
  return !!panel && !panel.hidden
}

export function setFieldToolsDockOpen(root: ParentNode, open: boolean): void {
  const panel = root.querySelector<HTMLElement>('#field-tools')
  const toggle = root.querySelector<HTMLButtonElement>('#field-tools-toggle')
  const waypoints = root.querySelector<HTMLElement>('#waypoints-drawer')
  const waypointsOpen = root.querySelector<HTMLElement>('#waypoints-open')
  if (panel) panel.hidden = !open
  if (toggle) {
    toggle.hidden = open
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
  }
  if (waypoints) waypoints.hidden = !open
  if (waypointsOpen) waypointsOpen.setAttribute('aria-expanded', open ? 'true' : 'false')
  const host = root instanceof Document
    ? root.body
    : root instanceof HTMLElement && root.matches('body')
      ? root
      : (root as Document | HTMLElement).ownerDocument?.body ?? (typeof document !== 'undefined' ? document.body : null)
  host?.classList.toggle('field-tools-open', open)
}

export function syncFieldToolsBadge(root: ParentNode, count: number): void {
  const badge = root.querySelector<HTMLElement>('#field-tools-badge')
  if (!badge) return
  const text = fieldToolsBadgeText(count)
  badge.hidden = !text
  badge.textContent = text
  const toggle = root.querySelector<HTMLElement>('#field-tools-toggle')
  if (toggle) {
    toggle.setAttribute('aria-label', text ? `Field tools, ${text} saved pin${text === '1' ? '' : 's'}` : 'Field tools')
  }
}
