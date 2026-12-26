/** Color swatch and Key label for a clicked polygon, taken from the same legend the map draws. */

import { echoStatus, ECHO_LAYER_ID } from './epaOverlays'
import { fireAgeBand, FIRE_BANDS } from './fieldOverlays'
import type { LegendSwatch } from './mapLegend'
import { isParcelPaintLayer, parcelOwnership, PRIVATE_PARCEL_COLOR, PRIVATE_PARCEL_STROKE } from './ownershipColor'

export interface KeyLayer {
  id: string
  title: string
  sourceLayer?: string | null
  legend?: LegendSwatch[]
}

export interface FeatureKey {
  color: string
  label: string
  shape: NonNullable<LegendSwatch['shape']> | 'square'
  small?: boolean
  mark?: LegendSwatch['mark']
  stroke?: string
  opacity?: number
  swatch: LegendSwatch
}

const PUBLIC_LAND_MGR: Record<string, string> = {
  BLM: 'Bureau of Land Management',
  USFS: 'Forest Service',
  FWS: 'Fish and Wildlife',
  NPS: 'Park Service',
  BOR: 'Reclamation',
  DOD: 'Defense',
  FED: 'Other federal',
  STATE: 'State',
  TRIBAL: 'Tribal',
  LOCAL: 'Local',
  OTHER: 'Other',
}

const SAGE_CLASS: Record<string, string> = {
  phma: 'Priority habitat',
  ghma: 'General habitat',
  ihma: 'Important habitat',
  'priority habitat': 'Priority habitat',
  'general habitat': 'General habitat',
  'important habitat': 'Important habitat',
}

const MANAGER_LABEL: Record<string, string> = {
  blm: 'Bureau of Land Management',
  usfs: 'U.S. Forest Service',
  fs: 'U.S. Forest Service',
  state: 'State',
  private: 'Private',
  pvt: 'Private',
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function lower(value: unknown): string {
  return text(value).toLowerCase()
}

function findSwatch(legend: LegendSwatch[], label: string): LegendSwatch | undefined {
  const want = label.toLowerCase()
  return legend.find(item => item.label.toLowerCase() === want)
    || legend.find(item => item.label.toLowerCase().includes(want) || want.includes(item.label.toLowerCase()))
}

function asKey(swatch: LegendSwatch, label: string): FeatureKey {
  return {
    color: swatch.color,
    label,
    shape: swatch.shape || 'square',
    stroke: swatch.stroke,
    opacity: swatch.opacity,
    small: swatch.small,
    mark: swatch.mark,
    swatch,
  }
}

function publicLandLabel(props: Record<string, unknown>): string {
  const mgr = text(props.mgr || props.agency).toUpperCase()
  if (PUBLIC_LAND_MGR[mgr]) return PUBLIC_LAND_MGR[mgr]
  const name = lower(props.mname || props.unit || props.manager)
  if (name.includes('forest')) return 'Forest Service'
  if (name.includes('land management') || name === 'blm') return 'Bureau of Land Management'
  if (name.includes('park')) return 'Park Service'
  if (name.includes('fish and wildlife') || name.includes('fish & wildlife')) return 'Fish and Wildlife'
  if (name.includes('reclamation')) return 'Reclamation'
  if (name.includes('defense') || name.includes('army') || name.includes('navy')) return 'Defense'
  if (name.includes('tribal') || name.includes('indian')) return 'Tribal'
  if (name.includes('state')) return 'State'
  if (name.includes('county') || name.includes('city') || name.includes('local')) return 'Local'
  return 'Other'
}

function sageLabel(props: Record<string, unknown>): string {
  const cls = lower(props.cls || props.Habitat_Type || props.habitat)
  if (SAGE_CLASS[cls]) return SAGE_CLASS[cls]
  const label = lower(props.label)
  if (SAGE_CLASS[label]) return SAGE_CLASS[label]
  if (label.includes('priority')) return 'Priority habitat'
  if (label.includes('important')) return 'Important habitat'
  if (label.includes('general')) return 'General habitat'
  return 'General habitat'
}

function managerLabel(props: Record<string, unknown>): string {
  const raw = lower(props.manager || props.label || props.adm_manage || props.ADMIN_AGEN)
  if (MANAGER_LABEL[raw]) return MANAGER_LABEL[raw]
  if (raw.includes('forest')) return 'U.S. Forest Service'
  if (raw.includes('land management') || raw.includes('blm')) return 'Bureau of Land Management'
  if (raw.includes('private')) return 'Private'
  if (raw.includes('state')) return 'State'
  return text(props.manager || props.label) || 'Land manager'
}

function fireLabel(props: Record<string, unknown>, nowYear = new Date().getFullYear()): string {
  if (props.active === true || lower(props.kind) === 'active' || lower(props.status) === 'active') {
    return 'Active perimeter or incident'
  }
  const year = props.FIRE_YEAR_INT ?? props.FIRE_YEAR ?? props.year ?? props.fireyear
  const band = fireAgeBand(year, nowYear)
  return FIRE_BANDS.find(item => item.id === band)?.label || 'Burned more than 7 years ago'
}

function foldLabel(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/s\b/g, '').trim()
}

/** True when the legend line only restates the layer or program name. */
export function repeatsLayerName(title: string, label: string): boolean {
  if (!title || !label) return false
  const a = foldLabel(title)
  const b = foldLabel(label)
  return !!a && !!b && (a === b || a.includes(b) || b.includes(a))
}

function huntIdentity(props: Record<string, unknown>): string {
  const unit = text(props.unit || props.label)
  const name = text(props.name)
  if (unit) return name && name !== unit ? `Unit ${unit} · ${name}` : `Unit ${unit}`
  return name
}

function soilIdentity(props: Record<string, unknown>): string {
  const name = text(props.muname || props.name)
  const capability = text(props.capability)
  const nccpiRaw = props.nccpi
  const nccpi = nccpiRaw == null || nccpiRaw === '' ? '' : Number(nccpiRaw)
  const key = text(props.mukey)
  const bits = [
    name,
    capability,
    Number.isFinite(nccpi) ? `NCCPI ${Number(nccpi).toFixed(3)}` : '',
    !name && key ? `Map unit ${key}` : '',
  ].filter(Boolean)
  return bits.join(' · ')
}

/** Real unit, zone, name, or identifier for the clicked feature. Empty when only a program name is known. */
export function featureIdentity(layer: KeyLayer, props: Record<string, unknown> = {}): string {
  const source = layer.sourceLayer || ''
  if (source === 'hunt' || /(?:-gmu|-hunt|-wmu)$/.test(layer.id) || layer.id === 'wy-elk' || layer.id === 'ca-deer') {
    return huntIdentity(props)
  }
  if (source === 'access') {
    return text(props.name || props.label || props.unit)
  }
  if (source === 'grazing' || layer.id.endsWith('-grazing') || layer.id === 'trust-leases') {
    return text(props.name || props.num || props.lease_id)
  }
  if (source === 'easements' || layer.id.endsWith('-easements')) {
    return text(props.name || props.holder)
  }
  if (source === 'winter' || layer.id.includes('-winter-')) {
    return text(props.species || props.label || props.value)
  }
  if (source === 'habitat' || layer.id === 'usfws-critical-habitat') {
    return text(props.name || props.unit || props.label)
  }
  if (source === 'migration' || layer.id.endsWith('-migration')) {
    return text(props.herd || props.name || props.label)
  }
  if (source === 'zoning' || layer.id === 'zoning') {
    return text(props.code || props.name || props.description)
  }
  if (source === 'flood' || layer.id === 'nfhl-flood') {
    const zone = text(props.FLD_ZONE || props.zone)
    return zone ? `Zone ${zone}` : ''
  }
  if (source === 'soils' || layer.id === 'ssurgo-soils' || layer.id.endsWith('-soils')) {
    return soilIdentity(props)
  }
  if (source === 'timber-harvest' || layer.id === 'usfs-timber-harvest') {
    return text(props.name || props.forest || props.unit)
  }
  if (source === 'opportunity-zones' || source === 'energy-communities' || source === 'hubzones') {
    return text(props.name || props.id)
  }
  if (/(?:-basins|-districts|-aquifers|-areas|-pinelands|-highlands)$/.test(layer.id) || layer.id === 'tx-edwards' || layer.id === 'ne-ogallala' || layer.id === 'az-ama') {
    const name = text(props.name)
    const code = text(props.b)
    if (name) return name
    return code ? `Area ${code}` : ''
  }
  if (layer.id === 'usda-phzm') return text(props.zone) ? `Zone ${text(props.zone)}` : ''
  if (layer.id === ECHO_LAYER_ID || layer.id.startsWith(`${ECHO_LAYER_ID}--`) || layer.sourceLayer === ECHO_LAYER_ID) {
    return text(props.name || props.id)
  }
  return text(props.name || props.unit || props.label || props.num || props.pid)
}

/** Mini-Key line: layer name plus the category that explains the drawn color. */
export function spotLegendLabel(layer: KeyLayer, swatch: LegendSwatch, props: Record<string, unknown> = {}): string {
  if (layer.sourceLayer === 'sagegrouse' || layer.id.endsWith('-sage-grouse')) {
    return `Sage-grouse habitat — ${swatch.label}`
  }
  if (layer.sourceLayer === 'publicland' || layer.id.endsWith('-public-land')) {
    return swatch.label
  }
  if (layer.id === 'blm-sma' || layer.sourceLayer === 'manager') {
    return swatch.label
  }
  if (layer.sourceLayer === 'wells' || layer.id.endsWith('-wells')) return 'Domestic well'
  if (layer.id === ECHO_LAYER_ID || layer.id.startsWith(`${ECHO_LAYER_ID}--`) || layer.sourceLayer === ECHO_LAYER_ID) {
    const identity = featureIdentity(layer, props)
    return identity ? `${swatch.label} — ${identity}` : swatch.label
  }
  const title = layer.sourceLayer === 'pou' || layer.id.endsWith('-pou')
    ? 'Place of use'
    : layer.title
  const identity = featureIdentity(layer, props)
  if (identity && !repeatsLayerName(title, identity) && !repeatsLayerName(swatch.label, identity)) {
    return `${title} — ${identity}`
  }
  if (!swatch.label || swatch.label === title || repeatsLayerName(title, swatch.label)) return title
  return `${title} — ${swatch.label}`
}

function isDiversionLayer(layer: KeyLayer): boolean {
  return layer.sourceLayer === 'pods' || layer.id.endsWith('-pods') || layer.id === 'wy-springs'
}

/** Legend swatch that matches this feature's drawn color. */
export function featureKey(layer: KeyLayer | null | undefined, props: Record<string, unknown> = {}): FeatureKey | null {
  if (!layer) return null
  const legend = layer.legend || []
  if (!legend.length) return null
  let swatch = legend[0]
  const parcelLayer = layer.sourceLayer === 'parcels' || layer.sourceLayer === 'taxlots' || isParcelPaintLayer(layer.id)
  if (parcelLayer) {
    // Show the parcel's true ownership color (Public land palette), or the Private swatch.
    const { category, color } = parcelOwnership(props)
    const taxLot = layer.sourceLayer === 'taxlots' || layer.id === 'tax-lots'
    if (category === 'Private') {
      const label = taxLot ? 'Private tax lot' : 'Private parcel'
      swatch = findSwatch(legend, label) || { label, color: PRIVATE_PARCEL_COLOR, shape: 'square', stroke: PRIVATE_PARCEL_STROKE }
      return asKey(swatch, swatch.label)
    }
    swatch = findSwatch(legend, category) || { label: category, color, shape: 'square', stroke: color }
    return asKey(swatch, (taxLot ? 'Tax lot' : 'Parcel') + ' — ' + category)
  } else if (layer.sourceLayer === 'publicland' || layer.id.endsWith('-public-land')) {
    swatch = findSwatch(legend, publicLandLabel(props)) || legend[legend.length - 1]
  } else if (layer.sourceLayer === 'sagegrouse' || layer.id.endsWith('-sage-grouse')) {
    swatch = findSwatch(legend, sageLabel(props)) || legend[0]
  } else if (layer.id === 'blm-sma' || layer.sourceLayer === 'manager') {
    swatch = findSwatch(legend, managerLabel(props)) || legend[0]
  } else if (layer.id === 'nifc-fires' || layer.sourceLayer === 'fires') {
    swatch = findSwatch(legend, fireLabel(props)) || legend[0]
  } else if (layer.id === 'water-curtailment') {
    const kind = lower(props.kind || props.status || props.label)
    swatch = legend.find(item => kind && item.label.toLowerCase().includes(kind)) || legend[0]
  } else if (isDiversionLayer(layer) && legend.length > 1) {
    // Same rule the map paint uses: dv/src containing UNDER, GROUND, or WELL is a groundwater diversion.
    const source = `${text(props.dv)} ${text(props.src)}`.toUpperCase()
    const ground = ['UNDER', 'GROUND', 'WELL'].some(word => source.includes(word))
    swatch = legend.find(item => item.label.toLowerCase().startsWith('groundwater')) || legend[0]
    if (!ground) swatch = legend.find(item => item.label.toLowerCase().startsWith('surface')) || legend[0]
  } else if (layer.id === ECHO_LAYER_ID || layer.id.startsWith(`${ECHO_LAYER_ID}--`) || layer.sourceLayer === ECHO_LAYER_ID) {
    const status = echoStatus(props)
    swatch = findSwatch(legend, status.legendLabel) || {
      label: status.legendLabel,
      color: status.color,
      shape: 'circle',
      stroke: status.stroke,
    }
  } else if (legend.length > 1) {
    const hint = text(props.label || props.kind || props.mname || props.name)
    swatch = (hint && findSwatch(legend, hint)) || legend[0]
  }
  return asKey(swatch, spotLegendLabel(layer, swatch, props))
}

export function featureKeyFromRegistry(
  layers: readonly KeyLayer[],
  layerId: string,
  props: Record<string, unknown> = {},
): FeatureKey | null {
  return featureKey(layers.find(item => item.id === layerId), props)
}
