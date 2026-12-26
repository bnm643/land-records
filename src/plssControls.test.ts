/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest'
import { mountPlssControls, syncPlssHints } from './plssControls'

function mounted(checked = false): HTMLElement {
  const block = document.createElement('div')
  mountPlssControls(block, {
    title: 'PLSS sections',
    checked,
    onParent: () => undefined,
    onPart: () => undefined,
  })
  return block
}

describe('PLSS layer row', () => {
  it('has a PLSS catalog add button and clickable township and section parts', () => {
    const block = mounted(false)
    const boxes = [...block.querySelectorAll('input[type="checkbox"]')]
    expect(boxes).toHaveLength(2)
    const parent = block.querySelector('.layer-item:not(.layer-sub)')
    expect(parent?.textContent).toContain('PLSS sections')
    expect(block.textContent).not.toContain('Section, township')
    const add = parent?.querySelector<HTMLButtonElement>('[data-catalog-layer="plss-grid"]')
    expect(add?.textContent).toBe('+')
    expect(add?.getAttribute('aria-pressed')).toBe('false')
    expect(parent?.querySelector('.legend-swatch')).toBeNull()
    const township = block.querySelector<HTMLInputElement>('input[data-plss-part="township"]')
    const section = block.querySelector<HTMLInputElement>('input[data-plss-part="section"]')
    expect(township?.checked).toBe(true)
    expect(section?.checked).toBe(true)
    expect(township?.disabled).toBe(false)
    expect(section?.disabled).toBe(false)
    section?.click()
    expect(section?.checked).toBe(false)
  })

  it('keeps a part toggleable and says to zoom in when the view is too far out', () => {
    const block = mounted(true)
    const section = block.querySelector<HTMLInputElement>('input[data-plss-part="section"]')
    syncPlssHints(block, 10, 0.4)
    const sectionHint = block.querySelector<HTMLElement>('[data-plss-hint="section"]')
    const townshipHint = block.querySelector<HTMLElement>('[data-plss-hint="township"]')
    expect(sectionHint?.hidden).toBe(false)
    expect(sectionHint?.textContent).toBe('Zoom in to see these lines.')
    expect(townshipHint?.hidden).toBe(true)
    expect(section?.disabled).toBe(false)
    section?.click()
    expect(section?.checked).toBe(false)
    syncPlssHints(block, 10, 0.4)
    expect(sectionHint?.hidden).toBe(true)
    syncPlssHints(block, 13, 0.4)
    section!.checked = true
    syncPlssHints(block, 13, 0.4)
    expect(sectionHint?.hidden).toBe(true)
    expect(townshipHint?.hidden).toBe(true)
  })

  it('notifies when a part is toggled', () => {
    const block = document.createElement('div')
    const onPart = vi.fn()
    mountPlssControls(block, {
      title: 'PLSS sections',
      checked: true,
      onParent: () => undefined,
      onPart,
    })
    const township = block.querySelector<HTMLInputElement>('input[data-plss-part="township"]')
    township?.click()
    township?.dispatchEvent(new Event('change'))
    expect(onPart).toHaveBeenCalledOnce()
  })
})
