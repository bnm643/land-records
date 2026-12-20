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
