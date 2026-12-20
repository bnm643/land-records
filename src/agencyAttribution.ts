/** Agency lines for the inspect panel. About keeps the full multi-state list. */

export interface AgencyState {
  id: string
  name: string
  agency: string
}

export interface AgencyLayer {
  id: string
  state?: string | null
  attribution?: string
  ready?: boolean
}

const WATER_IDS = /(?:-pou|-pods|-wells|-basins|-districts|-accounting)$/

function waterLayer(id: string): boolean {
  return WATER_IDS.test(id) || id === 'water-curtailment' || id === 'water-disputes'
}

function addName(names: string[], value: string | undefined) {
  const text = value?.trim()
  if (text && !names.includes(text)) names.push(text)
}

/** Keep semicolon-separated publishers that belong to the selected state. */
export function scopeAttribution(attribution: string, state: AgencyState | undefined): string {
  const text = attribution.trim()
  if (!text || !state) return text
  if (!text.includes(';')) return text
  const hits = text.split(';').map(part => part.trim()).filter(part => {
    if (!part) return false
    return part === state.agency
      || part.includes(state.agency)
      || part.includes(state.name)
  })
  return hits.length ? hits.join('; ') : state.agency
}

/** Water agencies for one state, including a second publisher such as a well bureau. */
export function agenciesForState(
  stateId: string,
  states: readonly AgencyState[],
  layers: readonly AgencyLayer[],
): string[] {
  const state = states.find(item => item.id === stateId)
  const names: string[] = []
  addName(names, state?.agency)
  for (const layer of layers) {
    if (layer.ready === false || !waterLayer(layer.id)) continue
    const layerState = layer.state || ''
    if (layerState === stateId) {
      addName(names, layer.attribution)
      continue
    }
    if (layerState.includes(',') && layer.attribution) {
      for (const part of scopeAttribution(layer.attribution, state).split(';')) addName(names, part)
    }
  }
  return names
}

export function stateAgencyLine(
  stateId: string,
  states: readonly AgencyState[],
  layers: readonly AgencyLayer[],
): string {
  return agenciesForState(stateId, states, layers).join(' · ')
}

/** Citation under a record. Multi-state water layers stay on the selected state. */
export function recordAgencyAttribution(
  layer: AgencyLayer,
  selectedStateId: string,
  states: readonly AgencyState[],
): string {
  const named = states.find(item => item.id === layer.state)
  if (named && waterLayer(layer.id)) return named.agency
  const selected = states.find(item => item.id === selectedStateId)
  const attribution = layer.attribution || ''
  if ((layer.state || '').includes(',') && attribution.includes(';')) {
    return scopeAttribution(attribution, selected)
  }
  return attribution
}
