/** Right-hand panel pieces for color keys, overlapping polygons, and hidden layers. */

import { clickedFeatureCards } from './clickedFeatures'
import { featureKey, type FeatureKey, type KeyLayer } from './featureKey'
import type { AlsoHit } from './alsoAtSpot'
import type { SpotFeature } from './spotReport'
import type { LayerGroupDef } from './layerGroups'
import { groupSpotSwatchesBySection, spotSectionTitle } from './spotSwatches'
import {
  miningClaimDetailRows,
  miningClaimGridHeading,
  type MiningClaimRecord,
} from './naturalResourceLayers'

export interface ShowLayerHost {
  isOn: (layerId: string) => boolean
  show: (layerId: string) => void
}

function swatchNode(key: FeatureKey): HTMLSpanElement {
  const mark = document.createElement('span')
  mark.className = `legend-swatch ${key.shape}${key.small ? ' small' : ''}${key.mark ? ` ${key.mark}` : ''} feature-key-swatch`
  mark.style.setProperty('--swatch', key.color)
  if (key.stroke) mark.style.setProperty('--swatch-stroke', key.stroke)
  if (key.shape === 'square') {
    const mix = Math.round((key.opacity ?? 0.35) * 100)
    mark.style.background = `color-mix(in srgb, ${key.color} ${mix}%, transparent)`
  }
  mark.title = key.label
  mark.setAttribute('aria-hidden', 'true')
  return mark
}

export function featureKeyPill(key: FeatureKey): HTMLElement {
  const pill = document.createElement('p')
  pill.className = 'feature-key'
  pill.dataset.field = 'feature-key'
  const label = document.createElement('span')
  label.className = 'feature-key-label'
  label.textContent = key.label
  pill.append(swatchNode(key), label)
  return pill
}

/** Compact Key for every visible polygon under the click, styled like the map legend. */
export function fillLayersAtSpot(
  host: HTMLElement,
  features: SpotFeature[],
  layers: readonly KeyLayer[],
  groups?: readonly LayerGroupDef[] | null,
): void {
  for (const node of [...host.querySelectorAll('.layers-at-spot')]) node.remove()
  const rows: Array<{ layerId: string; section: string; item: { key: FeatureKey; label: string } }> = []
  const seen = new Set<string>()
  for (const feature of features) {
    const layer = layers.find(item => item.id === feature.layerId)
    const key = featureKey(layer, feature.properties)
    if (!key) continue
    const stamp = `${feature.layerId}|${key.label}|${key.color}`
    if (seen.has(stamp)) continue
    seen.add(stamp)
    rows.push({
      layerId: feature.layerId,
      section: spotSectionTitle(feature.layerId, layers as ReadonlyArray<KeyLayer & { group?: string | null }>, groups),
      item: { key, label: key.label },
    })
  }
  if (!rows.length) return
  const section = document.createElement('section')
  section.className = 'layers-at-spot'
  section.dataset.field = 'layers-at-spot'
  const heading = document.createElement('h3')
  heading.className = 'layers-at-spot-heading'
  heading.textContent = 'Layers at this spot'
  section.append(heading)
  for (const group of groupSpotSwatchesBySection(rows, groups)) {
    const block = document.createElement('div')
    block.className = 'layers-at-spot-section'
    block.dataset.section = group.section
    const sub = document.createElement('p')
    sub.className = 'layers-at-spot-section-heading'
    sub.textContent = group.section
    block.append(sub)
    for (const row of group.items) {
      const line = document.createElement('div')
      line.className = 'legend-row layers-at-spot-row'
      const name = document.createElement('span')
      name.textContent = row.label
      line.append(swatchNode(row.key), name)
      block.append(line)
    }
    section.append(block)
  }
  host.prepend(section)
}

export function fillFeatureKey(host: HTMLElement, layer: KeyLayer | null | undefined, props: Record<string, unknown>): void {
  for (const node of [...host.querySelectorAll('[data-field="feature-key"]')]) node.remove()
  const key = featureKey(layer, props)
  if (!key) return
  const pill = featureKeyPill(key)
  host.prepend(pill)
}

export function fillOverlapStack(
  host: HTMLElement,
  features: SpotFeature[],
  layers: readonly KeyLayer[],
  opts: { collapsible?: boolean; skipLayerId?: string } = {},
): void {
  for (const node of [...host.querySelectorAll('.overlap-stack')]) node.remove()
  const stack = features.filter(feature => feature.layerId !== opts.skipLayerId)
  if (!stack.length) return
  const cards = clickedFeatureCards(stack)
  const section = document.createElement(opts.collapsible ? 'details' : 'section')
  section.className = 'overlap-stack'
  section.dataset.field = 'overlap-stack'
  if (opts.collapsible) {
    const summary = document.createElement('summary')
    summary.textContent = cards.length === 1 ? '1 overlapping feature' : `${cards.length} overlapping features`
    section.append(summary)
  } else {
    const heading = document.createElement('h3')
    heading.className = 'overlap-stack-heading'
    heading.textContent = cards.length === 1 ? 'Feature at this spot' : 'Overlapping features'
    section.append(heading)
  }
  const body = document.createElement('div')
  body.className = 'overlap-stack-body'
  for (const card of cards) {
    const article = document.createElement('article')
    article.className = 'clicked-feature'
    const layer = layers.find(item => item.id === card.layerId)
    const source = stack.find(item => item.layerId === card.layerId)
    const key = featureKey(layer, source?.properties || {})
    if (key) article.append(featureKeyPill(key))
    const title = document.createElement('p')
    title.className = 'clicked-feature-title'
    title.textContent = card.title
    const layerLine = document.createElement('p')
    layerLine.className = 'clicked-feature-layer'
    layerLine.textContent = card.layerTitle
    article.append(title, layerLine)
    if (card.rows.length) {
      const list = document.createElement('dl')
      list.className = 'clicked-feature-props'
      for (const row of card.rows.slice(0, 4)) {
        const dt = document.createElement('dt')
        dt.textContent = row.label
        const dd = document.createElement('dd')
        dd.textContent = row.value
        list.append(dt, dd)
      }
      article.append(list)
    }
    body.append(article)
  }
  section.append(body)
  host.append(section)
}

export function fillAlsoAtSpot(
  host: HTMLElement,
  hits: AlsoHit[],
  controls: ShowLayerHost,
): void {
  for (const node of [...host.querySelectorAll('.also-at-spot')]) node.remove()
  if (!hits.length) return
  const section = document.createElement('section')
  section.className = 'also-at-spot'
  section.dataset.field = 'also-at-spot'
  const heading = document.createElement('h3')
  heading.className = 'also-at-spot-heading'
  heading.textContent = 'Also at this spot (hidden layers)'
  section.append(heading)
  let lastHeading = ''
  for (const hit of hits) {
    if (hit.heading !== lastHeading) {
      lastHeading = hit.heading
      const group = document.createElement('p')
      group.className = 'also-at-spot-group'
      group.textContent = hit.heading
      section.append(group)
    }
    const row = document.createElement('div')
    row.className = 'also-at-spot-row'
    const copy = document.createElement('p')
    copy.className = 'also-at-spot-copy'
    const label = document.createElement('strong')
    label.textContent = hit.label
    copy.append(label)
    if (hit.detail) copy.append(document.createTextNode(` — ${hit.detail}`))
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'also-at-spot-show'
    button.dataset.layer = hit.layerId
    const sync = () => {
      const on = controls.isOn(hit.layerId)
      button.textContent = on ? 'Shown' : 'Show layer'
      button.disabled = on
      button.setAttribute('aria-pressed', on ? 'true' : 'false')
    }
    sync()
    button.addEventListener('click', () => {
      controls.show(hit.layerId)
      sync()
    })
    row.append(copy, button)
    section.append(row)
  }
  host.append(section)
}

export function fillClickedCardsWithKeys(
  host: HTMLElement,
  features: SpotFeature[],
  layers: readonly KeyLayer[],
): void {
  const cards = [...host.querySelectorAll<HTMLElement>('.clicked-features .clicked-feature')]
  const unique = clickedFeatureCards(features)
  cards.forEach((article, index) => {
    const card = unique[index]
    if (!card) return
    const source = features.find(item => item.layerId === card.layerId)
    const layer = layers.find(item => item.id === card.layerId)
    const key = featureKey(layer, source?.properties || {})
    if (!key || article.querySelector('.feature-key')) return
    article.prepend(featureKeyPill(key))
  })
}

function claimButtonLabel(claim: MiningClaimRecord): string {
  return [claim.name || claim.serial || 'Mining claim', claim.serial && claim.name ? claim.serial : '']
    .filter(Boolean)
    .join(' · ')
}

function paintClaimDetail(host: HTMLElement, claim: MiningClaimRecord) {
  host.replaceChildren()
  const list = document.createElement('dl')
  list.className = 'clicked-feature-props mining-claim-detail'
  for (const row of miningClaimDetailRows(claim)) {
    const dt = document.createElement('dt')
    dt.textContent = row.label
    const dd = document.createElement('dd')
    dd.textContent = row.value
    list.append(dt, dd)
  }
  host.append(list)
  if (claim.href.startsWith('https://')) {
    const link = document.createElement('a')
    link.href = claim.href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = 'BLM record'
    host.append(link)
  }
}

/** Lets the user inspect and pick each unpatented claim that shares one grid square. */
export function fillMiningClaimPicker(host: HTMLElement, claims: MiningClaimRecord[]): void {
  for (const node of [...host.querySelectorAll('.mining-claim-picker')]) node.remove()
  if (claims.length < 2) return
  const section = document.createElement('section')
  section.className = 'mining-claim-picker'
  section.dataset.field = 'mining-claim-picker'
  const heading = document.createElement('h3')
  heading.className = 'mining-claim-picker-heading'
  heading.textContent = miningClaimGridHeading(claims.length)
  const note = document.createElement('p')
  note.className = 'fine'
  note.textContent = 'These claims share the same mapped grid square. Pick a claim to read its published record.'
  const list = document.createElement('div')
  list.className = 'mining-claim-list'
  list.setAttribute('role', 'listbox')
  list.setAttribute('aria-label', heading.textContent)
  const detail = document.createElement('div')
  detail.className = 'mining-claim-selected'
  detail.dataset.field = 'mining-claim-selected'
  const select = (index: number) => {
    const claim = claims[index]
    if (!claim) return
    for (const button of list.querySelectorAll('button')) {
      const on = button.dataset.claimIndex === String(index)
      button.setAttribute('aria-selected', on ? 'true' : 'false')
      button.classList.toggle('is-selected', on)
    }
    paintClaimDetail(detail, claim)
  }
  claims.forEach((claim, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'mining-claim-option'
    button.dataset.claimIndex = String(index)
    button.setAttribute('role', 'option')
    const title = document.createElement('strong')
    title.textContent = claimButtonLabel(claim)
    button.append(title)
    const meta = [claim.kind, claim.status, claim.acres ? `${claim.acres} acres` : ''].filter(Boolean).join(' · ')
    if (meta) {
      const line = document.createElement('span')
      line.className = 'mining-claim-option-meta'
      line.textContent = meta
      button.append(line)
    }
    button.addEventListener('click', () => select(index))
    list.append(button)
  })
  section.append(heading, note, list, detail)
  host.append(section)
  select(0)
}
