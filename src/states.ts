/** Per-state catalog. Components read names and field labels from here. */

export interface CatalogState {
  id: string
  name: string
  agency: string
  source: string
  bounds: [[number, number], [number, number]]
  areaLabel: string
  areasPath: string | null
  ready: boolean
  /** ISO-style region. US today; CA or a global code can join the same catalog later. */
  region: string
}

export interface Catalog {
  labels: Record<string, string>
  states: CatalogState[]
}

export function parseCatalog(raw: unknown): Catalog {
  const data = raw && typeof raw === 'object' ? raw as { labels?: unknown; states?: unknown } : {}
  const labels: Record<string, string> = {}
  if (data.labels && typeof data.labels === 'object') {
    for (const [key, value] of Object.entries(data.labels)) {
      if (typeof value === 'string' && value) labels[key] = value
    }
  }
  const states: CatalogState[] = []
  if (Array.isArray(data.states)) {
    for (const row of data.states) {
      if (!row || typeof row !== 'object') continue
      const item = row as Partial<CatalogState>
      if (!item.id || !item.name || !item.agency || !item.source) continue
      if (!Array.isArray(item.bounds) || item.bounds.length !== 2) continue
      states.push({
        id: String(item.id),
        name: String(item.name),
        agency: String(item.agency),
        source: String(item.source),
        bounds: item.bounds as CatalogState['bounds'],
        areaLabel: item.areaLabel ? String(item.areaLabel) : 'Area',
        areasPath: item.areasPath ? String(item.areasPath) : null,
        ready: Boolean(item.ready),
        region: item.region ? String(item.region) : 'US',
      })
    }
  }
  return { labels, states }
}

export function stateById(catalog: Catalog, id: string): CatalogState | undefined {
  return catalog.states.find(item => item.id === id)
}

export function statesInRegion(catalog: Catalog, region: string): CatalogState[] {
  const code = region.trim().toUpperCase()
  return catalog.states.filter(state => (state.region || 'US').toUpperCase() === code)
}

export function fieldLabel(catalog: Catalog, key: string): string {
  return catalog.labels[key] || key
}

export function layerMatchesState(layerState: string | null | undefined, selected: string): boolean {
  if (!layerState || layerState === 'US' || layerState === selected) return true
  return layerState.split(',').some(part => part.trim() === selected)
}

export function layerMatchesAnyState(layerState: string | null | undefined, selected: readonly string[]): boolean {
  if (!layerState || layerState === 'US') return true
  if (!selected.length) return false
  return selected.some(id => layerMatchesState(layerState, id))
}
