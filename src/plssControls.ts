/** PLSS catalog row: add to the Key, plus township and section parts that stay clickable. */

import { plssPartHint, type PlssLevel } from './plss'

export interface PlssToggles {
  parent: boolean
  township: boolean
  section: boolean
}

function catalogParentRow(
  label: string,
  added: boolean,
  onToggle: () => void,
): HTMLDivElement {
  const row = document.createElement('div')
  row.className = 'layer-item'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = added ? 'layer-add is-added' : 'layer-add'
  button.dataset.catalogLayer = 'plss-grid'
  button.dataset.layer = 'plss-grid'
  button.setAttribute('aria-pressed', added ? 'true' : 'false')
  button.title = added ? 'Remove from Key' : 'Add to Key'
  button.setAttribute('aria-label', added ? `Remove ${label} from Key` : `Add ${label} to Key`)
  button.textContent = added ? '✓' : '+'
  button.addEventListener('click', onToggle)
  const name = document.createElement('span')
  name.className = 'layer-name'
  name.textContent = label
  row.append(button, name)
  return row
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
  const parent = catalogParentRow(options.title, options.checked, () => {
    const button = parent.querySelector('button')
    const next = button?.getAttribute('aria-pressed') !== 'true'
    options.onParent(next)
  })
  const township = checkboxRow('Township', true, true, options.onPart)
  const townshipInput = township.querySelector('input')
  if (townshipInput) townshipInput.dataset.plssPart = 'township'
  const section = checkboxRow('Section', true, true, options.onPart)
  const sectionInput = section.querySelector('input')
  if (sectionInput) sectionInput.dataset.plssPart = 'section'
  block.append(
    parent,
    township,
    hintLine('township'),
    section,
    hintLine('section'),
  )
}

export function syncPlssCatalogButton(root: ParentNode, added: boolean): void {
  const button = root.querySelector<HTMLButtonElement>('[data-catalog-layer="plss-grid"]')
  if (!button) return
  button.classList.toggle('is-added', added)
  button.setAttribute('aria-pressed', added ? 'true' : 'false')
  button.textContent = added ? '✓' : '+'
  const label = button.parentElement?.querySelector('.layer-name')?.textContent || 'PLSS'
  button.title = added ? 'Remove from Key' : 'Add to Key'
  button.setAttribute('aria-label', added ? `Remove ${label} from Key` : `Add ${label} to Key`)
}

function plssParentOn(root: ParentNode): boolean {
  const input = root.querySelector<HTMLInputElement>('input[data-layer="plss-grid"]')
    || (typeof document !== 'undefined'
      ? document.querySelector<HTMLInputElement>('#layer-visibility-state input[data-layer="plss-grid"]')
      : null)
  if (input) return input.checked
  const button = root.querySelector<HTMLButtonElement>('[data-catalog-layer="plss-grid"]')
  return button?.getAttribute('aria-pressed') === 'true'
}

export function readPlssToggles(root: ParentNode): PlssToggles {
  const township = root.querySelector<HTMLInputElement>('input[data-plss-part="township"]')
  const section = root.querySelector<HTMLInputElement>('input[data-plss-part="section"]')
  return {
    parent: plssParentOn(root),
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
