/** Map canvas gestures that are not waypoint entry.
 *
 * A right-button press belongs to the camera (MapLibre drag-rotate and pitch).
 * The browser context menu is suppressed on the canvas, and nothing is
 * created from it. Waypoints are added from Pin map center, Drop pin and then a
 * left click, or a one-finger long press on touch screens.
 */
export function suppressCanvasContextMenu(canvas: Pick<HTMLElement, 'addEventListener'>): void {
  canvas.addEventListener('contextmenu', (event: Event) => {
    event.preventDefault()
  })
}

/** Hover work is skipped while the camera is moving. */
export function shouldRunHover(state: { moving: boolean; pointerInside: boolean }): boolean {
  return state.pointerInside && !state.moving
}

/** A freehand stroke never grows past this many points. */
export const MAX_STROKE_POINTS = 4000
