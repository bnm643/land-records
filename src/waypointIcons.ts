/** Crisp teardrop pins. Color is a #rrggbb string; glyphs stay in the white head. */

import { categoryDef, normalizeColor, type WaypointCategory } from './waypoints'

const GLYPHS: Record<WaypointCategory, string> = {
  gate:
    '<rect x="0.8" y="0.4" width="1.7" height="11.2" rx="0.3"/>' +
    '<rect x="9.5" y="0.4" width="1.7" height="11.2" rx="0.3"/>' +
    '<rect x="0.8" y="2.2" width="10.4" height="1.5" rx="0.3"/>' +
    '<rect x="0.8" y="6.4" width="10.4" height="1.5" rx="0.3"/>',
  headgate:
    '<path d="M6 0.3C6 0.3 1.1 5.3 1.1 8a4.9 4.9 0 0 0 9.8 0C10.9 5.3 6 0.3 6 0.3z"/>',
  camp:
    '<path d="M6 0.4 11.7 11.5H0.3Z"/>' +
    '<path d="M6 4.1v7.4" stroke="#fff" stroke-width="1.15" fill="none"/>',
  glassing:
    '<circle cx="3.15" cy="6.5" r="2.65"/>' +
    '<circle cx="8.85" cy="6.5" r="2.65"/>' +
    '<rect x="4.7" y="5.55" width="2.6" height="1.7" rx="0.4"/>' +
    '<circle cx="3.15" cy="6.5" r="1.1" fill="#fff"/>' +
    '<circle cx="8.85" cy="6.5" r="1.1" fill="#fff"/>',
  trailhead:
    '<path d="M0.5 1.1h8.6L7.2 3.5 9.1 5.9H0.5z"/>' +
    '<rect x="3.35" y="5.9" width="1.7" height="5.5" rx="0.3"/>',
  hazard:
    '<path d="M6 0.15 11.8 11.5H0.2Z"/>' +
    '<rect x="5.25" y="3.6" width="1.5" height="4.15" rx="0.2" fill="#fff"/>' +
    '<rect x="5.25" y="8.45" width="1.5" height="1.5" rx="0.2" fill="#fff"/>',
  wildlife:
    '<ellipse cx="6" cy="8.7" rx="3.15" ry="2.3"/>' +
    '<circle cx="1.85" cy="4.55" r="1.35"/>' +
    '<circle cx="4.45" cy="2.15" r="1.4"/>' +
    '<circle cx="7.65" cy="2.25" r="1.4"/>' +
    '<circle cx="10.05" cy="4.75" r="1.25"/>',
  parking:
    '<path fill-rule="evenodd" d="M2.7 0.7h4.35a3.35 3.35 0 0 1 0 6.7H4.85V11.4H2.7V0.7zm2.15 1.6v3.5h1.95a1.75 1.75 0 0 0 0-3.5H4.85z"/>',
  custom:
    '<path d="M6 0.2 7.65 4.35h4.2L8.7 6.9l1.4 4.15L6 8.55 1.9 11.05 3.3 6.9 0.15 4.35h4.2z"/>',
}

const PIN_BODY =
  'M16 40.2C16 40.2 4.15 26.9 4.15 16.15 4.15 9.15 9.45 3.55 16 3.55s11.85 5.6 11.85 12.6C27.85 26.9 16 40.2 16 40.2z'

/** SVG markup for a map pin. Safe to assign to innerHTML: the color is hex-only. */
export function waypointPinSvg(category: WaypointCategory, color: string, selected = false): string {
  const fill = normalizeColor(color, categoryDef(category).color)
  const outline = selected
    ? `<path d="${PIN_BODY}" fill="none" stroke="#111827" stroke-width="4.4" stroke-linejoin="round"/>`
    : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 42" width="32" height="42" aria-hidden="true">` +
    outline +
    `<path d="${PIN_BODY}" fill="${fill}" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/>` +
    `<circle cx="16" cy="15.6" r="6.65" fill="#ffffff"/>` +
    `<g transform="translate(10 9.55)" fill="${fill}">${GLYPHS[category]}</g>` +
    `</svg>`
  )
}

// ---------------------------------------------------------------------------
// Imported waypoint icons: 30 original minimalist glyphs on a tinted badge.
// ---------------------------------------------------------------------------

export const FIELD_ICON_KEYS = [
  'elk', 'mule-deer', 'whitetail', 'antelope', 'moose', 'bear', 'bighorn-sheep', 'mountain-goat',
  'turkey', 'waterfowl', 'upland-bird', 'fish', 'predator',
  'glassing', 'treestand', 'blind', 'camera', 'shed', 'sign', 'harvest',
  'camp', 'truck', 'trailhead', 'gate', 'water', 'cabin', 'fence', 'hazard', 'photo', 'pin',
] as const

export type FieldIconKey = (typeof FIELD_ICON_KEYS)[number]

export interface FieldIconDef {
  key: FieldIconKey
  label: string
  color: string
  group: 'wildlife' | 'sign' | 'camp'
}

export const FIELD_ICONS: Record<FieldIconKey, FieldIconDef> = {
  'elk': { key: 'elk', label: 'Elk', color: '#b45309', group: 'wildlife' },
  'mule-deer': { key: 'mule-deer', label: 'Mule deer', color: '#a16207', group: 'wildlife' },
  'whitetail': { key: 'whitetail', label: 'Whitetail deer', color: '#92400e', group: 'wildlife' },
  'antelope': { key: 'antelope', label: 'Antelope (pronghorn)', color: '#ca8a04', group: 'wildlife' },
  'moose': { key: 'moose', label: 'Moose', color: '#78350f', group: 'wildlife' },
  'bear': { key: 'bear', label: 'Bear', color: '#44403c', group: 'wildlife' },
  'bighorn-sheep': { key: 'bighorn-sheep', label: 'Bighorn sheep', color: '#78716c', group: 'wildlife' },
  'mountain-goat': { key: 'mountain-goat', label: 'Mountain goat', color: '#64748b', group: 'wildlife' },
  'turkey': { key: 'turkey', label: 'Turkey', color: '#7f1d1d', group: 'wildlife' },
  'waterfowl': { key: 'waterfowl', label: 'Waterfowl', color: '#0e7490', group: 'wildlife' },
  'upland-bird': { key: 'upland-bird', label: 'Upland bird', color: '#9a3412', group: 'wildlife' },
  'fish': { key: 'fish', label: 'Fish', color: '#0369a1', group: 'wildlife' },
  'predator': { key: 'predator', label: 'Predator', color: '#57534e', group: 'wildlife' },
  'glassing': { key: 'glassing', label: 'Glassing spot', color: '#7c3aed', group: 'sign' },
  'treestand': { key: 'treestand', label: 'Tree stand', color: '#6d28d9', group: 'sign' },
  'blind': { key: 'blind', label: 'Blind', color: '#4d7c0f', group: 'sign' },
  'camera': { key: 'camera', label: 'Trail camera', color: '#4338ca', group: 'sign' },
  'shed': { key: 'shed', label: 'Shed antler', color: '#a8a29e', group: 'sign' },
  'sign': { key: 'sign', label: 'Animal sign', color: '#0f766e', group: 'sign' },
  'harvest': { key: 'harvest', label: 'Harvest', color: '#be123c', group: 'sign' },
  'camp': { key: 'camp', label: 'Camp', color: '#c2410c', group: 'camp' },
  'truck': { key: 'truck', label: 'Parking / vehicle', color: '#1d4ed8', group: 'camp' },
  'trailhead': { key: 'trailhead', label: 'Trailhead', color: '#15803d', group: 'camp' },
  'gate': { key: 'gate', label: 'Gate', color: '#4b5563', group: 'camp' },
  'water': { key: 'water', label: 'Water source', color: '#0284c7', group: 'camp' },
  'cabin': { key: 'cabin', label: 'Cabin', color: '#9a3412', group: 'camp' },
  'fence': { key: 'fence', label: 'Fence', color: '#525252', group: 'camp' },
  'hazard': { key: 'hazard', label: 'Hazard', color: '#dc2626', group: 'camp' },
  'photo': { key: 'photo', label: 'Photo', color: '#0891b2', group: 'camp' },
  'pin': { key: 'pin', label: 'Waypoint', color: '#ea580c', group: 'camp' },
}

export function isFieldIconKey(value: unknown): value is FieldIconKey {
  return typeof value === 'string' && (FIELD_ICON_KEYS as readonly string[]).includes(value)
}

export function fieldIconDef(key: FieldIconKey): FieldIconDef {
  return FIELD_ICONS[key] ?? FIELD_ICONS.pin
}

/**
 * Glyphs are drawn in a 24×24 box, centered near (12, 11). Solid shapes are
 * filled; strokes use the glyph color with round caps. Cut-outs use even-odd.
 */
const FIELD_GLYPHS: Record<FieldIconKey, string> = {
  // Elk: head with tall, swept multi-tine antlers.
  'elk':
    '<path d="M7.2 8.2C5.2 6.6 4.4 4.4 4.8 2.4M7.2 8.2 5.2 7.2M6.2 6.2 4.2 5.6M5.6 4.4 3.8 3.6" fill="none" stroke="W" stroke-width="1.1" stroke-linecap="round"/>' +
    '<path d="M16.8 8.2C18.8 6.6 19.6 4.4 19.2 2.4M16.8 8.2 18.8 7.2M17.8 6.2 19.8 5.6M18.4 4.4 20.2 3.6" fill="none" stroke="W" stroke-width="1.1" stroke-linecap="round"/>' +
    '<path d="M8.6 7.4 6.2 6.4l2.2 2.4zM15.4 7.4l2.4-1-2.2 2.4z"/>' +
    '<path d="M12 6.6c-2.3 0-3.6 1.8-3.4 4.1.2 2.2 1.2 4.3 2.3 6.1.4.7 1.8.7 2.2 0 1.1-1.8 2.1-3.9 2.3-6.1.2-2.3-1.1-4.1-3.4-4.1z"/>',
  // Mule deer: big mule ears with a forked rack.
  'mule-deer':
    '<path d="M9 7.6C7.6 5.6 7.4 3.6 8 2.2M8.4 4.8 6.8 3.6M15 7.6c1.4-2 1.6-4 1-5.4M15.6 4.8l1.6-1.2" fill="none" stroke="W" stroke-width="1.1" stroke-linecap="round"/>' +
    '<ellipse cx="6.2" cy="8.6" rx="3.4" ry="1.6" transform="rotate(-28 6.2 8.6)"/>' +
    '<ellipse cx="17.8" cy="8.6" rx="3.4" ry="1.6" transform="rotate(28 17.8 8.6)"/>' +
    '<path d="M12 7.2c-2 0-3.1 1.6-2.9 3.8.2 2.4 1.1 4.7 2 6.4.3.6 1.5.6 1.8 0 .9-1.7 1.8-4 2-6.4.2-2.2-.9-3.8-2.9-3.8z"/>',
  // Whitetail: side profile with the raised white tail flag.
  'whitetail':
    '<path d="M17.4 9.2c.6-2 .4-3.6-.6-5M17 6.4l1.6-.8" fill="none" stroke="W" stroke-width="1" stroke-linecap="round"/>' +
    '<path d="M5 11.8c-.4-1.8.4-3.2 2-3.6 1.4 1 2 2.4 1.8 3.8z"/>' +
    '<path d="M6.6 10.6c1.6-1.4 6-1.8 8.6-.8l2.6-3.4 2.4 1.2-1.4 1.8c-.8 1.2-1.4 2.2-1.8 3.4l-.6 5.2h-1.6l.2-3.8c-1.8.6-4.2.6-6 .1l-.6 3.7H6.8l.4-4.2c-.8-.8-1-2.1-.6-3.2z"/>',
  // Antelope: pronghorn with hooked prong horns and side-profile body.
  'antelope':
    '<path d="M16.4 8.6c.2-2.6.8-4.4 2.2-5.6M17.2 5.6l-1.6-.4M16.6 9c1.2-1.8 2.6-2.8 4.2-3" fill="none" stroke="W" stroke-width="1.1" stroke-linecap="round"/>' +
    '<path d="M5.4 12.2c-.2-2 .8-3.4 2.4-3.8 2.6-.6 6.6-.4 8.6.8l2-2.4 2 1.4-1.6 1.8c-.6.8-1 1.6-1.2 2.6l-.6 5.2h-1.6l.2-3.6c-2 .6-4.4.6-6.2 0l-.6 3.6H6.2l.4-4c-.8-.4-1.2-.8-1.2-1.6z"/>' +
    '<path d="M7.8 8.4 9.6 7.6l-.6 1.6z"/>',
  // Moose: broad palmate antlers and long muzzle.
  'moose':
    '<path d="M8.4 7.6C6 7.8 4 6.8 3 5l1.4.4L3.6 3.6l1.6 1L5 2.8l1.2 1.4L7.4 3l.4 2 1.2-1.2.2 2.4z"/>' +
    '<path d="M15.6 7.6c2.4.2 4.4-.8 5.4-2.6l-1.4.4.8-1.8-1.6 1L19 2.8l-1.2 1.4L16.6 3l-.4 2-1.2-1.2-.2 2.4z"/>' +
    '<path d="M12 6.4c-2.2 0-3.4 1.6-3.2 3.8l.6 3.2c-.6.4-.8 1-.6 1.8l.8 3c.2.8 1.4 1.2 2.4 1.2s2.2-.4 2.4-1.2l.8-3c.2-.8 0-1.4-.6-1.8l.6-3.2c.2-2.2-1-3.8-3.2-3.8z"/>' +
    '<path d="M10.8 15.6h2.4" stroke="C" stroke-width="0.9" stroke-linecap="round"/>',
  // Bear: round head with round ears.
  'bear':
    '<circle cx="7.2" cy="6.4" r="2.4"/><circle cx="16.8" cy="6.4" r="2.4"/>' +
    '<path d="M12 5.2c-3.8 0-6 2.6-6 5.8 0 3.8 2.6 6.6 6 6.6s6-2.8 6-6.6c0-3.2-2.2-5.8-6-5.8z"/>' +
    '<ellipse cx="12" cy="14.2" rx="2.6" ry="2" fill="C"/>' +
    '<ellipse cx="12" cy="13.4" rx="1.1" ry="0.8" fill="W"/>',
  // Bighorn sheep: ram head with curled horns.
  'bighorn-sheep':
    '<path d="M8.6 7.2C5.6 6.4 3.6 8.2 3.8 10.8c.2 2 1.8 3 3.2 2.4" fill="none" stroke="W" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M15.4 7.2c3-.8 5 1 4.8 3.6-.2 2-1.8 3-3.2 2.4" fill="none" stroke="W" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M12 6.2c-2.2 0-3.4 1.8-3.2 4 .2 2.6 1.2 5.4 2.3 7.2.3.6 1.5.6 1.8 0 1.1-1.8 2.1-4.6 2.3-7.2.2-2.2-1-4-3.2-4z"/>',
  // Mountain goat: short back-curved horns and chin beard.
  'mountain-goat':
    '<path d="M10 6.4C9.6 4.4 9 3.2 7.8 2.4M14 6.4c.4-2 1-3.2 2.2-4" fill="none" stroke="W" stroke-width="1.3" stroke-linecap="round"/>' +
    '<path d="M8.4 7.6 6.2 7l2 2zM15.6 7.6l2.2-.6-2 2z"/>' +
    '<path d="M12 5.8c-2.2 0-3.4 1.8-3.2 4 .2 2.4 1.1 4.6 2.1 6.2h2.2c1-1.6 1.9-3.8 2.1-6.2.2-2.2-1-4-3.2-4z"/>' +
    '<path d="M11 16h2l-.4 3.4h-1.2z"/>',
  // Turkey: fanned tail behind a small body and head.
  'turkey':
    '<path d="M12 13.4 3.6 9.2A9.4 9.4 0 0 1 12 3.8a9.4 9.4 0 0 1 8.4 5.4z"/>' +
    '<path d="M12 12.6 6.4 6.6M12 12.6V4.4M12 12.6l5.6-6" stroke="C" stroke-width="0.8" fill="none"/>' +
    '<ellipse cx="12" cy="14.8" rx="2.6" ry="3.2"/>' +
    '<circle cx="12" cy="11" r="1.3"/>',
  // Waterfowl: duck in profile on water.
  'waterfowl':
    '<path d="M4 13.2c1.2-2.4 4-3.4 6.6-2.6l3-4.4c.4-1.4 1.8-2.2 3.2-1.8l2.6.8-2.2.8c.4 1 .2 2.2-.6 3.2-1 2.8-3.4 4.8-6.6 5H6.2c-1.2 0-2.2-.4-2.2-1z"/>' +
    '<path d="M9.6 11.4c1.4-.4 3 .2 3.8 1.4-1.4.8-3 .8-4.2 0z" fill="C"/>' +
    '<path d="M3.6 17.6c1.4-.8 2.6-.8 4 0s2.6.8 4 0 2.6-.8 4 0 2.6.8 4 0" fill="none" stroke="W" stroke-width="1.1" stroke-linecap="round"/>',
  // Upland bird: pheasant with long tail.
  'upland-bird':
    '<path d="M8.2 12.4 2.4 17.8c2.6.4 5-.6 6.8-2.6z"/>' +
    '<path d="M7.6 12.6c.2-2.6 2.2-4.6 4.8-4.6 1.2 0 2.2.4 3 1.2l2.4-2.6.6 1.8 2 .6-2.2.8c.2 2.8-1.8 5.2-4.8 5.4-2.6.2-4.8-.8-5.8-2.6z"/>' +
    '<path d="M15.2 6.6 14.4 4.4" stroke="W" stroke-width="1" fill="none" stroke-linecap="round"/>',
  // Fish: side profile with tail.
  'fish':
    '<path d="M3.4 11.2c2.6-3.6 6.4-5.2 10-4.4 2.2.5 3.8 2.2 4.6 4.4-.8 2.2-2.4 3.9-4.6 4.4-3.6.8-7.4-.8-10-4.4z"/>' +
    '<path d="M17.4 11.2 21 7.6v7.2z"/>' +
    '<circle cx="6.8" cy="10.4" r="0.9" fill="C"/>',
  // Predator: wolf/coyote head with pointed ears.
  'predator':
    '<path d="M6.2 9.6 5.4 3.4l4.4 3.2h4.4l4.4-3.2-.8 6.2c.4 1 .4 2.2-.2 3.2l-3.4 4.8c-.6.8-1.4 1.2-2.2 1.2s-1.6-.4-2.2-1.2l-3.4-4.8c-.6-1-.6-2.2-.2-3.2z"/>' +
    '<path d="M10.8 14.6h2.4L12 16.2z" fill="C"/>',
  // Glassing: binoculars.
  'glassing':
    '<rect x="4" y="6.4" width="6.4" height="10.4" rx="2.2"/>' +
    '<rect x="13.6" y="6.4" width="6.4" height="10.4" rx="2.2"/>' +
    '<rect x="9.6" y="9" width="4.8" height="3" rx="0.8"/>' +
    '<rect x="5.4" y="4.6" width="3.6" height="2.2" rx="0.6"/>' +
    '<rect x="15" y="4.6" width="3.6" height="2.2" rx="0.6"/>' +
    '<circle cx="7.2" cy="14" r="1.6" fill="C"/><circle cx="16.8" cy="14" r="1.6" fill="C"/>',
  // Tree stand: ladder up to a platform with a seat.
  'treestand':
    '<path d="M7 19V5M11 19V5M7 8h4M7 11h4M7 14h4M7 17h4" stroke="W" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
    '<rect x="5.4" y="9.6" width="13.2" height="1.6" rx="0.5"/>' +
    '<path d="M14 9.6V6.2h3.6" stroke="W" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
    '<path d="M18.6 11.2v7.8" stroke="W" stroke-width="1.2" fill="none" stroke-linecap="round"/>',
  // Blind: low box blind with a viewing slit.
  'blind':
    '<path d="M4 8.6 12 4.2l8 4.4v9.6H4z"/>' +
    '<rect x="6.4" y="9.6" width="11.2" height="2" rx="0.6" fill="C"/>' +
    '<path d="M10.2 18.2v-4h3.6v4z" fill="C"/>',
  // Trail camera: strapped box with lens.
  'camera':
    '<rect x="5.4" y="4.2" width="13.2" height="15" rx="2"/>' +
    '<circle cx="12" cy="11" r="3.2" fill="C"/><circle cx="12" cy="11" r="1.5" fill="W"/>' +
    '<rect x="14.8" y="6" width="2.2" height="1.4" rx="0.4" fill="C"/>' +
    '<path d="M8.2 16.4h7.6" stroke="C" stroke-width="1" stroke-linecap="round"/>',
  // Shed antler: single dropped antler with tines.
  'shed':
    '<path d="M5 18.4c3.4-.2 6.6-1.8 8.8-4.6 1.6-2 2.4-4.6 2.2-7.4" fill="none" stroke="W" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M9.2 15.8 7.6 11.6M12.4 12.8l.4-4.6M14.8 9.8l3.2-2.2" fill="none" stroke="W" stroke-width="1.5" stroke-linecap="round"/>' +
    '<ellipse cx="4.8" cy="18.6" rx="1.8" ry="1.2"/>',
  // Animal sign: tracks.
  'sign':
    '<ellipse cx="8.2" cy="8" rx="2" ry="2.8" transform="rotate(-18 8.2 8)"/>' +
    '<ellipse cx="12.4" cy="7.2" rx="2" ry="2.8" transform="rotate(10 12.4 7.2)"/>' +
    '<ellipse cx="11.2" cy="14.4" rx="3.2" ry="3.8" transform="rotate(-6 11.2 14.4)"/>' +
    '<ellipse cx="17.6" cy="12.6" rx="1.4" ry="2" transform="rotate(24 17.6 12.6)"/>',
  // Harvest: game tag.
  'harvest':
    '<path d="M11.4 3.4h6.8a1.4 1.4 0 0 1 1.4 1.4v6.8L11 20.2 3.8 13z" fill-rule="evenodd"/>' +
    '<circle cx="15.8" cy="7.2" r="1.4" fill="C"/>' +
    '<path d="M8 11.6h5M7.4 14h4" stroke="C" stroke-width="1" stroke-linecap="round"/>',
  // Camp: tent.
  'camp':
    '<path d="M12 3.8 21 18.4H3z"/>' +
    '<path d="M12 9.4 16.6 18.4H7.4z" fill="C"/>' +
    '<path d="M12 9.4v9" stroke="W" stroke-width="0.8"/>',
  // Truck: pickup side profile.
  'truck':
    '<path d="M2.8 9.2h8.4v3.2h2.2l2.4-3.6h3.4l2.2 3.6v3.8H2.8z"/>' +
    '<path d="M14.6 12.4v-2.4h2l1.6 2.4z" fill="C"/>' +
    '<circle cx="7" cy="16.6" r="2" fill="W"/><circle cx="7" cy="16.6" r="0.9" fill="C"/>' +
    '<circle cx="17" cy="16.6" r="2" fill="W"/><circle cx="17" cy="16.6" r="0.9" fill="C"/>',
  // Trailhead: trail sign with hiker arrow.
  'trailhead':
    '<rect x="11.2" y="4" width="1.6" height="16" rx="0.5"/>' +
    '<path d="M4.4 5.2h12.4l2.4 2.4-2.4 2.4H4.4z"/>' +
    '<path d="M4.4 11.4h12.4l2.4 2.4-2.4 2.4H4.4z" transform="translate(2.4 0) scale(-1 1) translate(-21.6 0)"/>',
  // Gate: two posts with rails and diagonal brace.
  'gate':
    '<rect x="3" y="4.6" width="2" height="14.8" rx="0.5"/><rect x="19" y="4.6" width="2" height="14.8" rx="0.5"/>' +
    '<path d="M5 8h14M5 15.4h14" stroke="W" stroke-width="1.5"/>' +
    '<path d="M5.4 15.2 18.6 8.2" stroke="W" stroke-width="1.3"/>',
  // Water: spring drop with ripples.
  'water':
    '<path d="M12 3.2c0 0-5.2 5.8-5.2 9.2a5.2 5.2 0 0 0 10.4 0C17.2 9 12 3.2 12 3.2z"/>' +
    '<path d="M9.6 12.4a2.4 2.4 0 0 0 2 2.6" stroke="C" stroke-width="1" fill="none" stroke-linecap="round"/>',
  // Cabin: log cabin with roof.
  'cabin':
    '<path d="M2.8 10.6 12 3.6l9.2 7H19v8.4H5v-8.4z"/>' +
    '<rect x="10.2" y="13" width="3.6" height="6" fill="C"/>' +
    '<rect x="6.4" y="12" width="2.4" height="2.4" fill="C"/>',
  // Fence: barbed wire fence line.
  'fence':
    '<path d="M5.4 4.4v15M12 4.4v15M18.6 4.4v15" stroke="W" stroke-width="1.8" stroke-linecap="round"/>' +
    '<path d="M2.6 8.4h18.8M2.6 12h18.8M2.6 15.6h18.8" stroke="W" stroke-width="1"/>' +
    '<path d="M8.2 7.4v2M15 11v2M8.2 14.6v2" stroke="W" stroke-width="1"/>',
  // Hazard: warning triangle.
  'hazard':
    '<path d="M12 3.4 21.4 19.2H2.6z"/>' +
    '<rect x="11" y="8.6" width="2" height="5.4" rx="0.6" fill="C"/>' +
    '<rect x="11" y="15.2" width="2" height="2" rx="0.6" fill="C"/>',
  // Photo: picture with mountains and sun.
  'photo':
    '<rect x="3.2" y="5" width="17.6" height="13.6" rx="1.6"/>' +
    '<circle cx="8" cy="9.2" r="1.5" fill="C"/>' +
    '<path d="M4.6 17.2 9.4 11.6l3 3.2 2.8-3.6 4.2 6z" fill="C"/>',
  // Pin: generic map pin.
  'pin':
    '<path fill-rule="evenodd" d="M12 3.2a6.2 6.2 0 0 1 6.2 6.2c0 4.4-6.2 11-6.2 11s-6.2-6.6-6.2-11A6.2 6.2 0 0 1 12 3.2zm0 3.8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
}

function safeHex(color: string | null | undefined, fallback: string): string {
  const raw = (color ?? '').trim()
  return /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : fallback
}

/** Relative luminance, to pick a glyph color that reads on the badge. */
function isLight(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62
}

/**
 * SVG for an imported waypoint: tinted circular badge, dark outer ring and
 * white inner ring for contrast on satellite imagery, glyph in the middle.
 */
export function fieldIconSvg(key: FieldIconKey, color?: string | null, size = 24): string {
  const def = fieldIconDef(key)
  const badge = safeHex(color, def.color)
  const glyph = isLight(badge) ? '#111827' : '#ffffff'
  const cut = badge
  const body = FIELD_GLYPHS[def.key].replace(/W/g, glyph).replace(/C/g, cut)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="${glyph}">` +
    `<circle cx="12" cy="12" r="11.4" fill="#111827"/>` +
    `<circle cx="12" cy="12" r="10.3" fill="#ffffff"/>` +
    `<circle cx="12" cy="12" r="9.2" fill="${badge}"/>` +
    `<g transform="translate(12 11.6) scale(0.8) translate(-12 -11.2)">${body}</g>` +
    `</svg>`
  )
}

// ---------------------------------------------------------------------------
// Competitor icon mapping
// ---------------------------------------------------------------------------

function normalizeToken(value: string): string {
  let text = value
  try {
    text = decodeURIComponent(value)
  } catch {
    // keep raw
  }
  return text
    .toLowerCase()
    .replace(/^.*[\\/]/, '')
    .replace(/\.(png|jpe?g|svg|gif|webp|kml)$/i, '')
    .replace(/^(onx|on x|gaia|garmin|basemap|huntstand|google)[-_ ]+/, '')
    .replace(/[_\-.+]+/g, ' ')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Ordered rules: first match wins, so specific names come before generic ones. */
const ICON_RULES: Array<[RegExp, FieldIconKey]> = [
  [/\b(trail ?cam(era)?s?|game ?cam(era)?s?|camera trap|scout cam)\b/, 'camera'],
  [/\b(sheds?|shed antlers?|antler sheds?|dropped antlers?)\b/, 'shed'],
  [/\b(tree ?stands?|ladder stands?|climbing stands?|hang on|saddle hunting|saddle stand|stands?)\b/, 'treestand'],
  [/\b(blinds?|ground blinds?|pit blinds?|duck blinds?|layout)\b/, 'blind'],
  [/\b(glass(ing)?( knob| spot| point| hill)?|binoculars?|spotting scope|observation( point)?|lookout|overlook|vantage)\b/, 'glassing'],
  [/\b(harvest(ed)?|kill( site)?|tagged|tag|blood trail|downed)\b/, 'harvest'],
  [/\b(tracks?|hoof ?prints?|foot ?prints?|prints?|rubs?|scrapes?|scat|droppings|bedding|beds?|beds? site|wallows?|sign|game trail|rut|feathers?|scratch(es)?)\b/, 'sign'],
  [/\belk\b|\bwapiti\b|\b(bull|cow) elk\b/, 'elk'],
  [/\bmule ?(deer|ys?|ies)\b|\bmuley\b|\bmule deer\b/, 'mule-deer'],
  [/\bwhite ?tail(ed)?( deer)?\b|\bwhitetails?\b/, 'whitetail'],
  [/\b(prong ?horns?|antelope|speed goats?)\b/, 'antelope'],
  [/\bmoose\b/, 'moose'],
  [/\b(bears?|grizzl(y|ies)|black bears?)\b/, 'bear'],
  [/\b(bighorns?|big horn|sheep|rams?|ewes?|dalls?)\b/, 'bighorn-sheep'],
  [/\b(mountain goats?|goats?|billy)\b/, 'mountain-goat'],
  [/\b(turkeys?|gobblers?|toms?)\b/, 'turkey'],
  [/\b(waterfowl|ducks?|geese|goose|mallards?|pintails?|teal|canvasbacks?|swan)\b/, 'waterfowl'],
  [/\b(upland|pheasants?|quails?|grouse|chukars?|partridge|doves?|ptarmigan|woodcock|huns?)\b/, 'upland-bird'],
  [/\b(fish(ing)?|trout|bass|salmon|steelhead|walleye|pike|catch)\b/, 'fish'],
  [/\b(predators?|coyotes?|wol(f|ves)|mountain lions?|cougars?|bobcats?|fox(es)?|lynx)\b/, 'predator'],
  [/\b(deer|bucks?|does?|fawns?)\b/, 'mule-deer'],
  [/\b(trail ?heads?|trail head)\b/, 'trailhead'],
  [/\b(camps?|camp ?sites?|camp ?grounds?|tent|bivy)\b/, 'camp'],
  [/\b(parking|parked|truck|vehicle|trailhead parking|4x4|jeep|atv|side by side|pull ?off|pullout)\b/, 'truck'],
  [/\b(gates?|cattle ?guard|fence gate)\b/, 'gate'],
  [/\b(fences?|fence line|fence crossing)\b/, 'fence'],
  [/\b(water|springs?|troughs?|guzzlers?|tanks?|ponds?|drink(ing)? water|creek|stock tank|well)\b/, 'water'],
  [/\b(cabins?|lodges?|house|hut|shelter|shack|yurt)\b/, 'cabin'],
  [/\b(hazards?|danger|warning|caution|obstacle|washout|cliff)\b/, 'hazard'],
  [/\b(photos?|pictures?|scenic)\b/, 'photo'],
  [/\b(cameras?)\b/, 'camera'],
  [/\b(trail|hike|hiking)\b/, 'trailhead'],
  [/\b(wildlife|animal|game)\b/, 'sign'],
]

export interface MappedIcon {
  key: FieldIconKey
  label: string
  defaultColor: string
  matched: boolean
}

function matchRules(token: string): FieldIconKey | null {
  if (!token) return null
  if (isFieldIconKey(token.replace(/ /g, '-'))) return token.replace(/ /g, '-') as FieldIconKey
  for (const [rule, key] of ICON_RULES) {
    if (rule.test(token)) return key
  }
  return null
}

/**
 * Map a raw competitor icon/type token (onX, Gaia GPS, BaseMap, HuntStand,
 * Garmin <sym>, Google Earth icon href) to one of our icon keys. Falls back
 * to the waypoint name when the token is missing or unrecognized.
 */
export function mapCompetitorIcon(rawIcon: string | null | undefined, name?: string | null): MappedIcon {
  const token = normalizeToken(String(rawIcon ?? ''))
  let key = matchRules(token)
  if (!key && name) {
    const nameToken = normalizeToken(String(name))
    // Don't let "stand" in a name like "understand" matter; rules use word boundaries.
    key = matchRules(nameToken)
  }
  const matched = key !== null
  const def = fieldIconDef(key ?? 'pin')
  return { key: def.key, label: def.label, defaultColor: def.color, matched }
}

export function fieldIconImageId(key: FieldIconKey, color: string): string {
  return `olr-field-${key}-${safeHex(color, fieldIconDef(key).color).slice(1)}`
}

export interface ImageMapTarget {
  hasImage(id: string): boolean
  addImage(id: string, image: ImageData | ImageBitmap | { width: number; height: number; data: Uint8Array | Uint8ClampedArray }, options?: { pixelRatio?: number }): unknown
}

async function svgToImageData(svg: string, px: number): Promise<ImageData | null> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('icon load failed'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = px
    canvas.height = px
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, px, px)
    return ctx.getImageData(0, 0, px, px)
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Register a badge image for each icon/color pair (2× retina). Returns ids that loaded. */
export async function registerFieldIconImages(
  map: ImageMapTarget,
  pairs: ReadonlyArray<{ key: FieldIconKey; color: string }>,
  pixelRatio = 2,
): Promise<void> {
  const seen = new Set<string>()
  const jobs: Promise<void>[] = []
  for (const pair of pairs) {
    const id = fieldIconImageId(pair.key, pair.color)
    if (seen.has(id) || map.hasImage(id)) continue
    seen.add(id)
    jobs.push(svgToImageData(fieldIconSvg(pair.key, pair.color), 24 * pixelRatio).then(data => {
      if (data && !map.hasImage(id)) map.addImage(id, data, { pixelRatio })
    }))
  }
  await Promise.all(jobs)
}
