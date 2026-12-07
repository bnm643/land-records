/** PLSS layer row: one checkbox, plus township and section parts that stay clickable. */

import { plssPartHint, type PlssLevel } from './plss'

export interface PlssToggles {
  parent: boolean
  township: boolean
  section: boolean
}

function checkboxRow(
  label: string,
  checked: boolean,
  sub: boolean,
  onChange: () => void,
): HTMLLabelElement {
  const row = document.createElement('label')
  row.className = sub ? 'layer-item layer-sub' : 'layer-item'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.checked = checked
  input.addEventListener('change', onChange)
  const name = document.createElement('span')
  name.textContent = label
  row.append(input, name)
  return row
}

function hintLine(part: PlssLevel): HTMLParagraphElement {
  const line = document.createElement('p')
  line.className = 'fine'
  line.dataset.plssHint = part
  line.hidden = true
  return line
}

export function mountPlssControls(block: HTMLElement, options: {
  title: string
  checked: boolean
  onParent: (checked: boolean) => void
  onPart: () => void
}): void {
  const parent = checkboxRow(options.title, options.checked, false, () => {
    const input = parent.querySelector('input')
    options.onParent(Boolean(input?.checked))
  })
  const parentInput = parent.querySelector('input')
  if (parentInput) parentInput.dataset.layer = 'plss-grid'
  const township = checkboxRow('Township', true, true, options.onPart)
  const townshipInput = township.querySelector('input')
  if (townshipInput) townshipInput.dataset.plssPart = 'township'
  const section = checkboxRow('Section', true, true, options.onPart)
  const sectionInput = section.querySelector('input')
  if (sectionInput) sectionInput.dataset.plssPart = 'section'
  const about = document.createElement('p')
  about.className = 'fine'
  about.textContent = 'Section, township, and range lines.'
  block.append(
    parent,
    about,
    township,
    hintLine('township'),
    section,
    hintLine('section'),
  )
}

export function readPlssToggles(root: ParentNode): PlssToggles {
  const parent = root.querySelector<HTMLInputElement>('input[data-layer="plss-grid"]')
  const township = root.querySelector<HTMLInputElement>('input[data-plss-part="township"]')
  const section = root.querySelector<HTMLInputElement>('input[data-plss-part="section"]')
  return {
    parent: Boolean(parent?.checked),
    township: township ? township.checked : true,
    section: section ? section.checked : true,
  }
}

export function syncPlssHints(root: ParentNode, zoom: number, spanDeg: number): void {
  const toggles = readPlssToggles(root)
  for (const part of ['township', 'section'] as const) {
    const node = root.querySelector<HTMLElement>(`[data-plss-hint="${part}"]`)
    if (!node) continue
    const text = plssPartHint(part, zoom, spanDeg, toggles[part], toggles.parent)
    node.textContent = text
    node.hidden = text === ''
  }
}
