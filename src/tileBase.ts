/** Published PMTiles origin. Pages cannot host the places-of-use archives, so a
 *  production build that forgets VITE_TILE_BASE still has to request this bucket.
 *  The URL is public, not a secret.
 */
export const PUBLISHED_TILE_BASE = 'https://pub-3b137df492f0441da681070e77bf4091.r2.dev'

export function resolveTileBase(configured?: string | null): string {
  return String(configured || '').trim().replace(/\/$/, '') || PUBLISHED_TILE_BASE
}

export function pmtilesArchiveUrl(path: string, configured?: string | null): string {
  const tilePath = path.startsWith('/') ? path : `/${path}`
  return `pmtiles://${resolveTileBase(configured)}${tilePath}`
}
