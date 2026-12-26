/** One on-map key. Sidebar notes stay operational; definitions stay on the About page. */

import { CANAL_MIN_ZOOM } from './canals'
import { HARDINESS_ATTRIBUTION, HARDINESS_DISCLAIMER, HARDINESS_LAYER_ID } from './hardiness'
import { GAUGE_LAYER_ID, GAUGE_MIN_ZOOM } from './streamGauges'
import { isNortheastLayer } from './northeastLayers'
import {
  ALERTS_LAYER_ID,
  ALERT_MIN_ZOOM,
  OPEN_METEO_ATTRIBUTION,
  GOES_ATTRIBUTION,
  GOES_CLOUDS_LAYER_ID,
  RADAR_ATTRIBUTION,
  RADAR_LAYER_ID,
  SNOW_ATTRIBUTION,
  SNOW_DEPTH_LAYER_ID,
  SNOW_SWE_LAYER_ID,
  WIND_LAYER_ID,
  WIND_MIN_ZOOM,
} from './weather'
import {
  PRECIP_ATTRIBUTION,
  PRECIP_LAYER_ID,
  SNOWFALL_ATTRIBUTION,
  SNOWFALL_LAYER_ID,
  SNOWFALL_MIN_ZOOM,
} from './climateNormals'

export interface LegendSwatch {
  label: string
  color: string
  shape?: 'circle' | 'square' | 'outline' | 'line'
  stroke?: string
  opacity?: number
  small?: boolean
  mark?: 'dashed' | 'dotted'
}

export interface LegendLayer {
  id: string
  title: string
  sourceLayer?: string | null
  legend?: LegendSwatch[]
}

export interface LegendEntry {
  label: string
  swatch: LegendSwatch
}

export interface LegendSection {
  id: string
  title: string
  entries: LegendEntry[]
  notes: string[]
  columns: number
  /** One key line. The heading would repeat the entry. */
  single: boolean
  /** Registry layers that share this heading, including merged state copies. */
  layerIds: string[]
}

const BOUNDARY_LABEL: Record<string, string> = {
  'co-districts': 'Water district',
  'ut-areas': 'Water right area',
  'wa-basins': 'Water resource inventory area',
  'ca-basins': 'Hydrologic region',
}

const HUNT_LABEL: Record<string, string> = {
  'id-gmu': 'Game management unit',
  'co-gmu': 'Game management unit',
  'mt-hunt': 'Hunting district',
  'ut-gmu': 'Mule deer unit',
  'or-wmu': 'Wildlife management unit',
  'nv-hunt': 'Hunt unit',
  'wy-elk': 'Elk hunt area',
  'az-gmu': 'Game management unit',
  'wa-gmu': 'Game management unit',
  'nm-gmu': 'Game management unit',
  'ca-deer': 'Deer hunt zone',
}

/** Checkbox text. The same kind of layer uses one name in every state. */
export function layerMenuTitle(layer: LegendLayer): string {
  if (isNortheastLayer(layer.id)) return layer.title
  if (layer.sourceLayer === 'publicland') return 'Public land'
  if (layer.sourceLayer === 'grazing') return 'Grazing allotments'
  if (layer.sourceLayer === 'easements') return 'Conservation easements'
  if (layer.sourceLayer === 'wells') return 'Domestic wells'
  return layer.title
}

/**
 * A sidebar sentence only when the checkbox cannot say it.
 * Definitions stay off this list. Zoom and view limits stay on it.
 */
export function sidebarNote(layer: LegendLayer): string {
  if (layer.id === 'water-disputes') return 'Appears from zoom 6.'
  if (layer.id === ALERTS_LAYER_ID) return `In this view, from about zoom ${ALERT_MIN_ZOOM}. Click an area for details.`
  if (layer.id === WIND_LAYER_ID) return `Arrows show where the wind blows, from about zoom ${WIND_MIN_ZOOM}.`
  if (layer.id === SNOWFALL_LAYER_ID) return `Stations appear from about zoom ${SNOWFALL_MIN_ZOOM}.`
  if (layer.id === 'water-curtailment') return ''
  if (layer.id === 'tax-lots') return 'Appears from zoom 13. Coverage depends on the state source.'
  if (layer.sourceLayer === 'canals') return `Appears from zoom ${CANAL_MIN_ZOOM}. Names appear as you zoom in.`
  if (layer.id === GAUGE_LAYER_ID) return `In this view, from about zoom ${GAUGE_MIN_ZOOM}.`
  if (layer.id === 'nifc-fires') return 'In this view, from about zoom 5.'
  if (layer.id === 'snotel-stations') return 'In this view, from about zoom 6.'
  if (layer.id === 'usfs-mvum') return 'Appears from zoom 8.'
  if (layer.id === 'blm-gtlf') return 'Appears from zoom 7.'
  if (layer.id === 'nwi-wetlands') return 'Appears from zoom 10.'
  if (layer.id === 'usfs-range') return 'Appears from zoom 6.'
  if (layer.id === 'usfws-critical-habitat' || layer.sourceLayer === 'migration') return 'In this view, from about zoom 6.'
  if (layer.id === 'infra-transmission') return 'In this view, from about zoom 6.'
  if (layer.id === 'infra-pipelines' || layer.id === 'infra-rail' || layer.id === 'infra-airports') return 'In this view, from about zoom 7.'
  if (layer.id === 'infra-substations') return 'In this view, from about zoom 8.'
  if (layer.id === 'nid-dams') return 'In this view, from about zoom 7.'
  if (layer.id === 'epa-superfund' || layer.id === 'epa-brownfields') return 'In this view, from about zoom 7.'
  if (layer.id === 'epa-echo') return 'In this view, from about zoom 8.'
  if (layer.id === 'opportunity-zones' || layer.id === 'ira-energy-communities') return 'In this view, from about zoom 6.'
  if (layer.id === 'hubzones') return 'In this view, from about zoom 7.'
  if (layer.id === 'infra-hospitals') return 'In this view, from about zoom 9.'
  if (layer.id === 'infra-cell-towers' || layer.id === 'infra-fire-stations') return 'In this view, from about zoom 10.'
  if (layer.id === 'infra-asr-towers') return 'In this view, from about zoom 9.'
  if (layer.id === 'infra-broadband') return 'In this view, from about zoom 11.'
  if (layer.id === 'blm-mining-claims' || layer.id === 'blm-oil-gas-leases' || layer.id === 'usfs-timber-harvest') return 'In this view, from about zoom 9.'
  if (layer.id === 'usgs-wbd-huc8') return 'In this view, from about zoom 5.'
  if (layer.id === 'usgs-wbd-huc10') return 'In this view, from about zoom 7.'
  if (layer.id === 'usgs-wbd-huc12') return 'In this view, from about zoom 8.'
  if (layer.id === 'usfs-wilderness' || layer.id === 'blm-wilderness' || layer.id === 'blm-wsa' || layer.id === 'usfs-roadless' || layer.id === 'usgs-quaternary-faults') return 'In this view, from about zoom 6.'
  if (layer.id === 'blm-wild-horse-hma') return 'In this view, from about zoom 5.'
  if (layer.id === 'usfs-mineral-rights' || layer.id === 'usfs-rec-sites') return 'In this view, from about zoom 8.'
  if (layer.id === 'usfs-nfs-trails' || layer.id === 'usfs-wui') return 'In this view, from about zoom 9.'
  if (layer.id === 'rap-cover-2025') return 'Annual forb and grass cover, from about zoom 6.'
  if (layer.id === 'nass-cdl-2025') return 'Cropland class, from about zoom 4.'
  if (layer.id === 'fcc-mobile-coverage') return 'In this view, from about zoom 7.'
  if (layer.id === 'noaa-hms-smoke') return 'Latest NOAA smoke analysis, from about zoom 3.'
  if (layer.id === 'nasa-viirs-hotspots') return 'Latest VIIRS thermal anomalies, from about zoom 3.'
  if (layer.id === 'landfire-fbfm40') return 'In this view, from about zoom 7.'
  if (layer.id === 'zoning') return 'In this view, from about zoom 11.'
  if (layer.sourceLayer === 'hunt') return 'The number shows as you zoom in.'
  return ''
}

function sectionTitle(layer: LegendLayer): string {
  if (layer.id === 'blm-sma') return 'Land manager'
  if (layer.id === 'usgs-slope') return 'Slope'
  if (layer.id === 'usgs-slope-angle') return 'Slope angle shading'
  if (layer.id === 'usgs-aspect') return 'Slope aspect'
  if (layer.id === 'usgs-contours') return 'Elevation contours'
  if (layer.id === SNOW_DEPTH_LAYER_ID) return 'Snow depth'
  if (layer.id === SNOW_SWE_LAYER_ID) return 'Snow water equivalent'
  if (layer.id === PRECIP_LAYER_ID) return 'Average annual precipitation'
  if (layer.id === SNOWFALL_LAYER_ID) return 'Average annual snowfall'
  if (layer.id === HARDINESS_LAYER_ID) return 'Plant hardiness'
  if (layer.id === 'nifc-fires') return 'Wildfire burn scars'
  if (layer.id === 'snotel-stations') return 'SNOTEL snowpack'
  if (layer.id === 'usdm-drought') return 'U.S. Drought Monitor'
  if (layer.id === 'usfs-mvum') return 'Forest roads and trails'
  if (layer.id === 'blm-gtlf') return 'BLM routes'
  if (layer.id === 'nwi-wetlands') return 'Wetlands'
  if (layer.id === 'usfs-range') return 'Forest Service range'
  if (isNortheastLayer(layer.id)) return layer.title
  if (layer.sourceLayer === 'publicland') return 'Public land'
  if (layer.sourceLayer === 'grazing') return 'Grazing allotments'
  if (layer.sourceLayer === 'easements') return 'Conservation easements'
  if (layer.sourceLayer === 'wells') return 'Domestic wells'
  if (layer.sourceLayer === 'sagegrouse') return 'Sage-grouse habitat'
  if (layer.sourceLayer === 'migration') return 'Migration corridors'
  if (layer.id === 'usfws-critical-habitat') return 'Critical habitat'
  if (layer.id === 'co-swa') return 'State wildlife areas'
  if (layer.id === 'wy-springs') return 'Spring permits'
  if (layer.id === 'water-disputes') return 'Disputes'
  if (layer.id === 'water-curtailment') return 'Curtailment & Calls'
  if (layer.sourceLayer === 'pods') return 'Points of diversion'
  if (layer.sourceLayer === 'pou') return 'Places of use'
  if (layer.id === 'co-districts') return 'Water districts'
  if (layer.id === 'ut-areas') return 'Water right areas'
  if (layer.id === 'nm-basins') return 'Declared underground water basins'
  if (layer.id.endsWith('-basins')) return 'Administrative basins'
  if (layer.id.endsWith('-districts')) return layer.title
  if (layer.id.endsWith('-aquifers')) return 'Aquifers'
  return layerMenuTitle(layer)
}

function entryLabel(layer: LegendLayer, swatch: LegendSwatch): string {
  if (BOUNDARY_LABEL[layer.id]) return BOUNDARY_LABEL[layer.id]
  if (HUNT_LABEL[layer.id]) return HUNT_LABEL[layer.id]
  if (layer.sourceLayer === 'winter') return layer.title
  return swatch.label
}

/** Notes that already lived on the map key, not sidebar definitions. */
function sectionNotes(layer: LegendLayer): string[] {
  if (layer.id === 'blm-sma') return ['Bureau of Land Management']
  if (layer.id === 'usgs-slope' || layer.id === 'usgs-slope-angle' || layer.id === 'usgs-aspect' || layer.id === 'usgs-contours') {
    return ['U.S. Geological Survey']
  }
  if (layer.id === HARDINESS_LAYER_ID) return [HARDINESS_DISCLAIMER, HARDINESS_ATTRIBUTION]
  if (layer.id === GOES_CLOUDS_LAYER_ID) return [GOES_ATTRIBUTION]
  if (layer.id === RADAR_LAYER_ID) return [RADAR_ATTRIBUTION]
  if (layer.id === ALERTS_LAYER_ID) return ['NOAA National Weather Service']
  if (layer.id === WIND_LAYER_ID) return [OPEN_METEO_ATTRIBUTION]
  if (layer.id === SNOW_DEPTH_LAYER_ID || layer.id === SNOW_SWE_LAYER_ID) return [SNOW_ATTRIBUTION]
  if (layer.id === PRECIP_LAYER_ID) return [PRECIP_ATTRIBUTION]
  if (layer.id === SNOWFALL_LAYER_ID) return [SNOWFALL_ATTRIBUTION]
  if (layer.id === 'water-disputes') {
    return ['Open court cases and filed protests. Protest windows stay on the notice.']
  }
  return []
}

/** Same Key heading from two states is one section. */
export function mergeLegendSections(sections: readonly LegendSection[]): LegendSection[] {
  const merged: LegendSection[] = []
  for (const section of sections) {
    const existing = merged.find(item => item.title === section.title)
    if (!existing) {
      merged.push({
        ...section,
        entries: [...section.entries],
        notes: [...section.notes],
        layerIds: [...(section.layerIds || [section.id])],
      })
      continue
    }
    const seen = new Set(existing.entries.map(entry => `${entry.label}|${entry.swatch.color}|${entry.swatch.shape || ''}`))
    for (const entry of section.entries) {
      const stamp = `${entry.label}|${entry.swatch.color}|${entry.swatch.shape || ''}`
      if (seen.has(stamp)) continue
      seen.add(stamp)
      existing.entries.push(entry)
    }
    for (const note of section.notes) {
      if (!existing.notes.includes(note)) existing.notes.push(note)
    }
    existing.columns = Math.max(existing.columns, section.columns)
    existing.single = existing.entries.length === 1 && existing.notes.length === 0 && existing.columns === 1
    for (const id of section.layerIds || [section.id]) {
      if (!existing.layerIds.includes(id)) existing.layerIds.push(id)
    }
  }
  return merged
}

/** Sections for layers in the Key, in registry order. Layers with no swatches still get a heading. */
export function mapLegendSections(layers: readonly LegendLayer[], on: ReadonlySet<string>): LegendSection[] {
  const sections: LegendSection[] = []
  for (const layer of layers) {
    if (!on.has(layer.id)) continue
    const swatches = layer.legend || []
    const entries = swatches.map(swatch => ({ label: entryLabel(layer, swatch), swatch }))
    const notes = sectionNotes(layer)
    const columns = layer.id === HARDINESS_LAYER_ID || layer.id === 'usgs-aspect' || layer.id === 'usgs-slope-angle' || layer.id === 'nifc-fires' || layer.id === 'usdm-drought' || layer.id === SNOW_DEPTH_LAYER_ID || layer.id === SNOW_SWE_LAYER_ID || layer.id === PRECIP_LAYER_ID ? 2 : 1
    sections.push({
      id: layer.id,
      title: sectionTitle(layer),
      entries,
      notes,
      columns,
      single: entries.length === 1 && notes.length === 0 && columns === 1,
      layerIds: [layer.id],
    })
  }
  return mergeLegendSections(sections)
}
