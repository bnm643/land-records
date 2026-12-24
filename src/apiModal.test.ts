// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  API_ENDPOINTS,
  API_MCP_URL,
  API_PAID_CURL,
  API_SAMPLE_CURL,
  apiButtonHtml,
  apiModalHtml,
  bindApiModal,
  isApiHash,
} from './apiModal'
import { parseShare } from './share'

const FORBIDDEN = [
  'bnm.farm',
  'Moore',
  'Mackay',
  'Alder Creek',
  'Big Lost River',
  'Basin 34',
  'Arco',
  'Butte',
  'Custer County',
  'Idaho Falls',
]

describe('API modal copy', () => {
  it('lists live x402 prices and exact query parameter names', () => {
    expect(API_ENDPOINTS.map(row => [row.path, row.price, row.params])).toEqual([
      ['/v1/parcel-dossier', '$0.05 USDC', 'lat, lon'],
      ['/v1/whats-here', '$0.01 USDC', 'lat, lon'],
      ['/v1/water-right', '$0.01 USDC', 'state, id'],
      ['/v1/curtailment', '$0.005 USDC', 'state, status, lat, lon'],
    ])
    const html = apiModalHtml()
    expect(html).toContain('pay-per-call USDC on Base')
    expect(html).toContain('no accounts or API keys')
    expect(html).toContain('curl -s &quot;https://api.openlandrecords.org/sample&quot;')
    expect(html).toContain('lat=45.6770&amp;lon=-111.0429')
    expect(html).toContain(API_MCP_URL)
    expect(html).toContain('https://api.openlandrecords.org/sample')
    expect(html).toContain('https://api.openlandrecords.org/openapi.json')
    expect(html).toContain('https://api.openlandrecords.org/.well-known/x402')
    expect(html).toContain('https://api.openlandrecords.org/llms.txt')
    expect(html).toContain('https://api.openlandrecords.org/mcp')
    for (const phrase of FORBIDDEN) {
      expect(html, phrase).not.toContain(phrase)
      expect(apiButtonHtml(), phrase).not.toContain(phrase)
    }
  })

  it('treats #api as a modal hash and leaves map share parsing empty', () => {
    expect(isApiHash('#api')).toBe(true)
    expect(isApiHash('api')).toBe(true)
    expect(isApiHash('#lat=45.67700&lng=-111.04290')).toBe(false)
    expect(parseShare('#api')).toEqual({})
  })

  it('opens from the API button, copies a snippet, and clears #api on close', async () => {
    document.body.innerHTML = `${apiButtonHtml()}${apiModalHtml()}`
    const writeMapHash = vi.fn(() => {
      history.replaceState(null, '', `${location.pathname}${location.search}`)
    })
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const modal = bindApiModal(writeMapHash)
    const dialog = document.getElementById('api-dialog') as HTMLDialogElement
    expect(dialog.open).toBe(false)
    document.getElementById('api-btn')?.click()
    expect(dialog.open).toBe(true)
    expect(location.hash).toBe('#api')
    expect(modal.holdsHash()).toBe(true)
    document.querySelector<HTMLButtonElement>('[data-copy="api-sample-curl"]')?.click()
    await Promise.resolve()
    expect(writeText).toHaveBeenCalledWith(API_SAMPLE_CURL)
    document.getElementById('api-close')?.click()
    expect(dialog.open).toBe(false)
    expect(writeMapHash).toHaveBeenCalled()
    expect(location.hash).toBe('')
    expect(modal.holdsHash()).toBe(false)
  })

  it('is wired into the public shell without changing Smart Feeds delivery copy', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain('apiButtonHtml()')
    expect(app).toContain('apiModalHtml()')
    expect(app).toContain('isApiHash(location.hash)')
    expect(app).toContain('webhook / x402 delivery are coming soon')
  })
})
