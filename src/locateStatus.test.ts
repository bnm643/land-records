/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LOCATE_DENIED,
  LOCATE_FINDING,
  LOCATE_STATUS_MS,
  LOCATE_TIMEOUT,
  LOCATE_UNAVAILABLE,
  LOCATE_UNSUPPORTED,
  bindLocateStatus,
  locateErrorMessage,
  locateStatusHtml,
  type LocateStatusHandle,
} from './locateStatus'

function mount(): { host: HTMLElement; status: LocateStatusHandle } {
  document.body.innerHTML = locateStatusHtml()
  const host = document.getElementById('locate-status')
  if (!host) throw new Error('locate-status missing')
  return { host, status: bindLocateStatus(host) }
}

describe('location status banner', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('maps geolocation errors to the existing copy', () => {
    expect(locateErrorMessage({ code: 1 })).toBe(LOCATE_DENIED)
    expect(locateErrorMessage({ code: 3 })).toBe(LOCATE_TIMEOUT)
    expect(locateErrorMessage({ code: 2 })).toBe(LOCATE_UNAVAILABLE)
  })

  it('includes an accessible dismiss button', () => {
    const { host } = mount()
    const button = host.querySelector<HTMLButtonElement>('.locate-status-dismiss')
    expect(button?.type).toBe('button')
    expect(button?.getAttribute('aria-label')).toBe('Dismiss location message')
    expect(button?.textContent).toBe('×')
  })

  it('auto-dismisses the denied-permission banner after about 5 seconds', () => {
    const { host, status } = mount()
    status.show(LOCATE_DENIED)
    expect(host.hidden).toBe(false)
    expect(host.querySelector('.locate-status-text')?.textContent).toBe(LOCATE_DENIED)

    vi.advanceTimersByTime(LOCATE_STATUS_MS - 1)
    expect(host.hidden).toBe(false)

    vi.advanceTimersByTime(1)
    expect(host.hidden).toBe(true)
    expect(host.querySelector('.locate-status-text')?.textContent).toBe('')
  })

  it('resets the auto-dismiss timer when the banner is shown again', () => {
    const { host, status } = mount()
    status.show(LOCATE_DENIED)
    vi.advanceTimersByTime(3000)
    status.show(LOCATE_TIMEOUT)
    expect(host.querySelector('.locate-status-text')?.textContent).toBe(LOCATE_TIMEOUT)

    vi.advanceTimersByTime(3000)
    expect(host.hidden).toBe(false)

    vi.advanceTimersByTime(2000)
    expect(host.hidden).toBe(true)
  })

  it('lets the user dismiss the banner immediately', () => {
    const { host, status } = mount()
    status.show(LOCATE_DENIED)
    host.querySelector<HTMLButtonElement>('.locate-status-dismiss')?.click()
    expect(host.hidden).toBe(true)
    expect(host.querySelector('.locate-status-text')?.textContent).toBe('')

    vi.advanceTimersByTime(LOCATE_STATUS_MS)
    expect(host.hidden).toBe(true)
  })

  it('auto-dismisses finding, timeout, unavailable, and unsupported messages too', () => {
    const { host, status } = mount()
    for (const message of [LOCATE_FINDING, LOCATE_TIMEOUT, LOCATE_UNAVAILABLE, LOCATE_UNSUPPORTED]) {
      status.show(message)
      expect(host.hidden).toBe(false)
      vi.advanceTimersByTime(LOCATE_STATUS_MS)
      expect(host.hidden).toBe(true)
    }
  })

  it('cancels a pending auto-dismiss when the banner is hidden after a fix', () => {
    const { host, status } = mount()
    status.show(LOCATE_DENIED)
    status.hide()
    expect(host.hidden).toBe(true)

    status.show(LOCATE_TIMEOUT)
    vi.advanceTimersByTime(LOCATE_STATUS_MS - 1)
    expect(host.hidden).toBe(false)
    vi.advanceTimersByTime(1)
    expect(host.hidden).toBe(true)
  })
})
