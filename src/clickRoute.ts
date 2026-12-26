/**
 * Where a map click opens.
 *
 * Water rights (places of use, diversions, linked diversion markers), parcels, and other
 * record layers open their detail panel, which draws the place-of-use <-> diversion lines.
 * Infrastructure pins (substations, fire stations, hospitals, airports, cell towers, and
 * antenna structures) open the same dedicated facility readout as EPA sites, dams, and gauges.
 * Infrastructure lines and broadband blocks, plus bare ground, open the universal "What's here"
 * spot report with the clicked feature cards.
 */

import { isInfraLayer, isInfraPointLayer } from './infraLayers'

export type ClickTarget = 'details' | 'spot'

export interface ClickRouteInput {
  /** Rendered layer id of the picked feature, e.g. 'id-pou--fill' or 'link-points'. */
  hitLayerId?: string | null
  /** Registry layer id that owns the picked paint layer, if any. */
  layerId?: string | null
}

/** Linked diversion markers drawn for a selected place of use (or the reverse). */
export function isLinkPointLayer(id: string | null | undefined): boolean {
  return id === 'link-points'
}

/** True for water-right places of use and points of diversion / diversions. */
export function isWaterRightLayer(id: string | null | undefined): boolean {
  if (!id) return false
  return id.endsWith('-pou') || id.endsWith('-pods') || id === 'wy-springs'
}

/** Giant administrative outlines. A click that only hits one of these is bare ground. */
export function isOutlineClickLayer(id: string | null | undefined): boolean {
  if (!id) return false
  const base = id.replace(/--\d+$/, '')
  return base.endsWith('-basins')
    || base.endsWith('-districts')
    || base.endsWith('-aquifers')
    || base === 'tx-edwards'
    || base === 'ne-ogallala'
}

export function clickTarget(input: ClickRouteInput): ClickTarget {
  if (isLinkPointLayer(input.hitLayerId)) return 'details'
  if (!input.hitLayerId && !input.layerId) return 'spot'
  if (isInfraPointLayer(input.layerId) || isInfraPointLayer(input.hitLayerId)) return 'details'
  if (isInfraLayer(input.layerId)) return 'spot'
  if (isOutlineClickLayer(input.layerId) || isOutlineClickLayer(input.hitLayerId)) return 'spot'
  if (input.layerId) return 'details'
  return 'spot'
}
