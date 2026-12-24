/** Clicked map features as compact What's here cards. Skip internal GIS junk. */

import { SUBSTATION_LAYER_ID, infraDetailRows, isInfraLayer } from './infraLayers'
import { isNaturalResourceLayer, naturalResourceDetailRows } from './naturalResourceLayers'
import { isNationalOverlayLayer, nationalDetailRows } from './nationalOverlays'
import { epaDetailRows, isEpaOverlayLayer } from './epaOverlays'
import { featureKey, type KeyLayer } from './featureKey'
import { spotRows, type SpotFeature } from './spotReport'

const JUNK_KEY = /^(objectid|objectid_1|fid|oid|gid|globalid|shape(_?(area|length|len))?|st_area.*|st_length.*|shape|geom|geometry|bbox|layer|sourcelayer|source_layer|tile)$/i
const PLACEHOLDER = /^(null|undefined|nan|none|n\/a|unknown|-9999+(\.0+)?)$/i
const TITLE_KEYS = ['name', 'title', 'label', 'facility', 'arpt_name', 'unit', 'wr', 'pid', 'callsign', 'owner']

export interface FeaturePropertyRow {
  label: string
  value: string
}

export interface ClickedFeatureCard {
  layerId: string
  layerTitle: string
  title: string
  rows: FeaturePropertyRow[]
}

export function isJunkPropertyKey(key: string): boolean {
  const trimmed = key.trim()
  if (!trimmed || trimmed.startsWith('_')) return true
  return JUNK_KEY.test(trimmed.replace(/\s+/g, '_'))
}

export function formatPropertyValue(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value !== 'string') return ''
  const text = value.trim()
  if (!text || PLACEHOLDER.test(text)) return ''
  return text
}

export function humanizePropertyKey(key: string): string {
  const spaced = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
  if (!spaced) return key
  if (spaced === spaced.toUpperCase() && spaced.replace(/\s+/g, '').length <= 6) return spaced
  return spaced.replace(/\w\S*/g, word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
}

function attr(props: Record<string, unknown>, key: string): string {
  const want = key.toLowerCase()
  for (const [name, value] of Object.entries(props)) {
    if (name.toLowerCase() === want) return formatPropertyValue(value)
  }
  return ''
}

/** Card heading that names an electric substation, so it is never mistaken for a water diversion. */
export const SUBSTATION_CARD_HEADING = 'Electric substation'

export function clickedFeatureTitle(feature: SpotFeature): string {
  const labeled = spotRows([feature])[0]?.label?.trim()
  if (labeled && labeled !== feature.title) return labeled
  for (const key of TITLE_KEYS) {
    const value = attr(feature.properties, key)
    if (value) return value
  }
  return labeled || feature.title
}

export function formattedFeatureProperties(
  layerId: string,
  props: Record<string, unknown>,
  limit = 8,
): FeaturePropertyRow[] {
  if (isInfraLayer(layerId)) {
    return infraDetailRows(layerId, props)
      .map(row => ({ label: row.label, value: formatPropertyValue(row.value) }))
      .filter(row => row.value)
      .slice(0, limit)
  }
  if (isNationalOverlayLayer(layerId)) {
    return nationalDetailRows(layerId, props)
      .map(row => ({ label: row.label, value: formatPropertyValue(row.value) }))
      .filter(row => row.value)
      .slice(0, limit)
  }
  if (isNaturalResourceLayer(layerId)) {
    return naturalResourceDetailRows(layerId, props)
      .map(row => ({ label: row.label, value: formatPropertyValue(row.value) }))
      .filter(row => row.value)
      .slice(0, limit)
  }
  if (isEpaOverlayLayer(layerId)) {
    return epaDetailRows(layerId, props)
      .map(row => ({ label: row.label, value: formatPropertyValue(row.value) }))
      .filter(row => row.value)
      .slice(0, limit)
  }
  if (layerId === 'ssurgo-soils') {
    const nccpiText = (value: unknown): string => {
      if (value == null || value === '') return ''
      const numeric = Number(value)
      return Number.isFinite(numeric) ? numeric.toFixed(3) : ''
    }
    return [
      { label: 'Map unit', value: formatPropertyValue(props.muname || props.name) },
      { label: 'Map unit key', value: formatPropertyValue(props.mukey) },
      { label: 'Capability class', value: formatPropertyValue(props.capability) },
      { label: 'NCCPI', value: nccpiText(props.nccpi) },
      { label: 'NCCPI corn', value: nccpiText(props.nccpiCorn) },
      { label: 'NCCPI small grains', value: nccpiText(props.nccpiSmallGrains) },
    ].filter(row => row.value).slice(0, limit)
  }
  const rows: FeaturePropertyRow[] = []
  const seen = new Set<string>()
  for (const [key, value] of Object.entries(props)) {
    if (isJunkPropertyKey(key)) continue
    const formatted = formatPropertyValue(value)
    if (!formatted) continue
    const label = humanizePropertyKey(key)
    const stamp = `${label}|${formatted}`
    if (seen.has(stamp)) continue
    seen.add(stamp)
    rows.push({ label, value: formatted })
    if (rows.length >= limit) break
  }
  return rows
}

export function clickedFeatureKey(feature: SpotFeature): string {
  const title = clickedFeatureTitle(feature)
  return `${feature.layerId}|${title}|${attr(feature.properties, 'id') || attr(feature.properties, 'wr') || attr(feature.properties, 'pid')}`
}

export function uniqueClickedFeatures(features: SpotFeature[]): SpotFeature[] {
  const seen = new Set<string>()
  const out: SpotFeature[] = []
  for (const feature of features) {
    const key = clickedFeatureKey(feature)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(feature)
  }
  return out
}

export function clickedFeatureCards(features: SpotFeature[]): ClickedFeatureCard[] {
  return uniqueClickedFeatures(features).map(feature => {
    const title = clickedFeatureTitle(feature)
    const rows = formattedFeatureProperties(feature.layerId, feature.properties)
      .filter(row => row.value !== title)
    if (feature.sourceLayer === 'wells' || feature.layerId.endsWith('-wells')) {
      return { layerId: feature.layerId, layerTitle: 'Domestic wells', title, rows }
    }
    if (feature.layerId === SUBSTATION_LAYER_ID) {
      // Heading says what the dot is; the published name (if any) stays as the Facility row.
      const name = formatPropertyValue(feature.properties.name)
      const facility = name && name !== 'Substation' ? [{ label: 'Facility', value: name }] : []
      return {
        layerId: feature.layerId,
        layerTitle: feature.title,
        title: SUBSTATION_CARD_HEADING,
        rows: [...facility, ...rows.filter(row => row.label !== 'Facility')],
      }
    }
    return {
      layerId: feature.layerId,
      layerTitle: feature.title,
      title,
      rows,
    }
  })
}

export function fillClickedFeatureCards(host: HTMLElement, features: SpotFeature[], layers: readonly KeyLayer[] = []): void {
  for (const node of [...host.querySelectorAll('.clicked-features, .clicked-feature')]) node.remove()
  const cards = clickedFeatureCards(features)
  if (!cards.length) return
  const wrap = document.createElement('section')
  wrap.className = 'clicked-features'
  wrap.dataset.field = 'clicked-features'
  const heading = document.createElement('h3')
  heading.className = 'clicked-features-heading'
  heading.textContent = cards.length === 1 ? 'Clicked feature' : 'Overlapping features'
  wrap.append(heading)
  const unique = uniqueClickedFeatures(features)
  for (const [index, card] of cards.entries()) {
    const article = document.createElement('article')
    article.className = 'clicked-feature'
    const source = unique[index]
    const key = featureKey(layers.find(item => item.id === card.layerId), source?.properties || {})
    if (key) {
      const pill = document.createElement('p')
      pill.className = 'feature-key'
      pill.dataset.field = 'feature-key'
      const mark = document.createElement('span')
      mark.className = `legend-swatch ${key.shape}${key.small ? ' small' : ''}${key.mark ? ` ${key.mark}` : ''} feature-key-swatch`
      mark.style.setProperty('--swatch', key.color)
      if (key.stroke) mark.style.setProperty('--swatch-stroke', key.stroke)
      mark.setAttribute('aria-hidden', 'true')
      const keyLabel = document.createElement('span')
      keyLabel.className = 'feature-key-label'
      keyLabel.textContent = key.label
      pill.append(mark, keyLabel)
      article.append(pill)
    }
    const layer = document.createElement('p')
    layer.className = 'clicked-feature-layer'
    layer.textContent = card.layerTitle
    const title = document.createElement('p')
    title.className = 'clicked-feature-title'
    title.textContent = card.title
    article.append(layer, title)
    if (card.rows.length) {
      const list = document.createElement('dl')
      list.className = 'clicked-feature-props'
      for (const row of card.rows) {
        const dt = document.createElement('dt')
        dt.textContent = row.label
        const dd = document.createElement('dd')
        dd.textContent = row.value
        list.append(dt, dd)
      }
      article.append(list)
    }
    wrap.append(article)
  }
  host.prepend(wrap)
}
