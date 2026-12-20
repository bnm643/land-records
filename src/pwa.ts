/** Register the Open Land Records service worker for offline boot. */

export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  const start = () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* Installability still works from the manifest if registration fails. */
    })
  }
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
}

export function isAppOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

export const OFFLINE_LAYER_NOTE = 'This layer needs a network connection. Cached map tiles and saved records still work.'
export const OFFLINE_OPENET_NOTE = 'Estimated water use needs a network connection.'
export const OFFLINE_SPOT_NOTE = 'Live agency lookups are paused while offline. Cached records on this map still show.'
