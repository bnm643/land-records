/** Esri World Imagery Wayback releases, one per calendar year. */

export interface WaybackRelease {
  releaseNum: number
  date: string
  title: string
}

export const CURRENT_IMAGERY_TILES = [
  'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
]

export function waybackTileUrl(releaseNum: number): string {
  return (
    'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/' +
    `default028mm/MapServer/tile/${releaseNum}/{z}/{y}/{x}`
  )
}

export function parseWaybackConfig(raw: unknown): WaybackRelease[] {
  if (!raw || typeof raw !== 'object') return []
  const list: WaybackRelease[] = []
  for (const [key, value] of Object.entries(raw as Record<string, { itemTitle?: string }>)) {
    const releaseNum = Number(key)
    if (!Number.isFinite(releaseNum)) continue
    const title = String(value?.itemTitle || '')
    const match = title.match(/(\d{4}-\d{2}-\d{2})/)
    if (!match) continue
    list.push({ releaseNum, date: match[1], title })
  }
  list.sort((a, b) => a.date.localeCompare(b.date))
  return list
}

/** Latest release in each year, oldest year first. */
export function waybackYears(releases: WaybackRelease[]): Array<{ year: number; release: WaybackRelease }> {
  const byYear = new Map<number, WaybackRelease>()
  for (const release of releases) {
    const year = Number(release.date.slice(0, 4))
    if (!Number.isFinite(year)) continue
    const prev = byYear.get(year)
    if (!prev || release.date > prev.date) byYear.set(year, release)
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, release]) => ({ year, release }))
}
