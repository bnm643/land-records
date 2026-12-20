/** Transient map banner for My location. Errors must not stay on a small screen. */

export const LOCATE_STATUS_MS = 5000

export const LOCATE_FINDING = 'Finding your location…'
export const LOCATE_DENIED = 'Location permission was denied. You can still search or click the map.'
export const LOCATE_TIMEOUT = 'Location timed out. Try again, or search for a place.'
export const LOCATE_UNAVAILABLE = 'Location is unavailable right now. Search or click the map instead.'
export const LOCATE_UNSUPPORTED = 'Location is not available in this browser.'

export function locateErrorMessage(error: Pick<GeolocationPositionError, 'code'>): string {
  if (error.code === 1) return LOCATE_DENIED
  if (error.code === 3) return LOCATE_TIMEOUT
  return LOCATE_UNAVAILABLE
}

export function locateStatusHtml(): string {
  return `<div id="locate-status" class="locate-status" role="status" hidden>
          <p class="locate-status-text"></p>
          <button type="button" class="locate-status-dismiss" aria-label="Dismiss location message">×</button>
        </div>`
}

export interface LocateStatusHandle {
  show(message: string): void
  hide(): void
  dispose(): void
}

export function bindLocateStatus(
  host: HTMLElement,
  options?: { dismissMs?: number },
): LocateStatusHandle {
  const dismissMs = options?.dismissMs ?? LOCATE_STATUS_MS
  const text = host.querySelector<HTMLElement>('.locate-status-text')
  const dismiss = host.querySelector<HTMLButtonElement>('.locate-status-dismiss')
  let timer: number | undefined

  const clearTimer = () => {
    if (timer == null) return
    window.clearTimeout(timer)
    timer = undefined
  }

  const hide = () => {
    clearTimer()
    host.hidden = true
    if (text) text.textContent = ''
  }

  const show = (message: string) => {
    clearTimer()
    if (text) text.textContent = message
    host.hidden = false
    timer = window.setTimeout(hide, dismissMs)
  }

  const onDismiss = (event: Event) => {
    event.preventDefault()
    hide()
  }
  dismiss?.addEventListener('click', onDismiss)

  return {
    show,
    hide,
    dispose() {
      clearTimer()
      dismiss?.removeEventListener('click', onDismiss)
    },
  }
}
