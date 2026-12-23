import { describe, expect, it } from 'vitest'
import { MemoryEventStore } from '../src/eventStore'
import {
  aggregateTraffic,
  classifyUserAgent,
  isOwnIp,
  parseMapEvent,
  sanitizeMeta,
  tagRequest,
} from '../src/events'
import { handleRequest } from '../src/index'
import { TEST_ENV } from './helpers'

const SITE = 'https://openlandrecords.org'
const SESSION = 'tab_session_01'

function eventRequest(body: unknown, init: RequestInit & { cf?: Record<string, unknown> } = {}): Request {
  const headers = new Headers(init.headers)
  if (!headers.has('Origin')) headers.set('Origin', SITE)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'text/plain')
  if (!headers.has('User-Agent')) headers.set('User-Agent', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36')
  const request = new Request('https://api.openlandrecords.org/events', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as Request & { cf?: Record<string, unknown> }
  if (init.cf) request.cf = init.cf
  return request
}

describe('map event validation', () => {
  it('accepts a compact anonymous event', () => {
    const parsed = parseMapEvent({
      event: 'parcel_click',
      sessionId: SESSION,
      state: 'wy',
      layer: 'wy-parcels',
      meta: 'on',
    })
    expect(parsed).toEqual({
      ok: true,
      event: {
        event: 'parcel_click',
        sessionId: SESSION,
        state: 'WY',
        layer: 'wy-parcels',
        meta: 'on',
      },
    })
  })

  it('rejects unknown events, short session ids, and personal meta', () => {
    expect(parseMapEvent({ event: 'page_view', sessionId: SESSION }).ok).toBe(false)
    expect(parseMapEvent({ event: 'search', sessionId: 'short' }).ok).toBe(false)
    expect(sanitizeMeta('owner@example.com')).toBeNull()
    expect(parseMapEvent({ event: 'search', sessionId: SESSION, meta: 'Jane Doe' }).ok).toBe(false)
  })
})

describe('bot and own-network tagging', () => {
  it('flags crawlers, empty agents, and headless browsers', () => {
    expect(classifyUserAgent('Googlebot/2.1')).toEqual({ uaClass: 'bot', isBot: true })
    expect(classifyUserAgent('Mozilla/5.0 HeadlessChrome/131.0')).toEqual({ uaClass: 'headless', isBot: true })
    expect(classifyUserAgent('')).toEqual({ uaClass: 'empty', isBot: true })
    expect(classifyUserAgent('Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36').isBot).toBe(false)
  })

  it('tags the configured own IPv6 prefixes', () => {
    expect(isOwnIp('2605:59ca:20a5:d608:abcd::1')).toBe(true)
    expect(isOwnIp('2605:59c7:a000:18dd::9')).toBe(true)
    expect(isOwnIp('2a09:bac1:76a0::42')).toBe(true)
    expect(isOwnIp('2001:db8::1')).toBe(false)
  })

  it('records country, ASN, bot, and own flags from the request', () => {
    const request = eventRequest(
      { event: 'search', sessionId: SESSION },
      {
        headers: {
          Origin: SITE,
          'User-Agent': 'curl/8.5.0',
          'CF-Connecting-IP': '2605:59ca:20a5:d608::20',
          Referer: 'https://openlandrecords.org/?q=river',
        },
        cf: { country: 'US', region: 'Wyoming', asn: 14593, asOrganization: 'Example Transit' },
      },
    )
    expect(tagRequest(request)).toMatchObject({
      country: 'US',
      region: 'Wyoming',
      asn: 14593,
      asOrg: 'Example Transit',
      referrer: 'openlandrecords.org',
      uaClass: 'bot',
      isBot: true,
      isOwn: true,
    })
  })
})

describe('event intake and summary', () => {
  it('stores a browser event and answers CORS only for the public site', async () => {
    const store = new MemoryEventStore()
    const denied = await handleRequest(
      eventRequest({ event: 'search', sessionId: SESSION }, { headers: { Origin: 'https://evil.example' } }),
      TEST_ENV,
      { eventStore: store, now: () => 1_700_000_000_000 },
    )
    expect(denied.status).toBe(403)
    expect(store.rows).toHaveLength(0)

    const preflight = await handleRequest(
      new Request('https://api.openlandrecords.org/events', {
        method: 'OPTIONS',
        headers: { Origin: SITE, 'Access-Control-Request-Method': 'POST' },
      }),
      TEST_ENV,
      { eventStore: store },
    )
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(SITE)

    const stored = await handleRequest(
      eventRequest(
        { event: 'search', sessionId: SESSION, state: 'MT', meta: 'submit' },
        { cf: { country: 'US', asn: 13335, asOrganization: 'Cloudflare' } },
      ),
      TEST_ENV,
      { eventStore: store, now: () => 1_700_000_000_000 },
    )
    expect(stored.status).toBe(204)
    expect(store.rows).toHaveLength(1)
    expect(store.rows[0]).toMatchObject({
      event: 'search',
      sessionId: SESSION,
      state: 'MT',
      country: 'US',
      asn: 13335,
      isBot: false,
      isOwn: false,
    })
    expect(JSON.stringify(store.rows[0])).not.toMatch(/\d{1,3}(?:\.\d{1,3}){3}/)
  })

  it('aggregates human traffic and excludes bots and own sessions', async () => {
    const store = new MemoryEventStore()
    const now = 1_700_000_100_000
    const env = { ...TEST_ENV, EVENTS_ADMIN_TOKEN: 'digest-token' }
    const posts = [
      eventRequest({ event: 'session_start', sessionId: 'human_session_a', state: 'CO' }),
      eventRequest({ event: 'map_explore', sessionId: 'human_session_a', state: 'CO' }),
      eventRequest({ event: 'parcel_click', sessionId: 'human_session_a', state: 'CO', layer: 'co-parcels' }),
      eventRequest({ event: 'water_right_click', sessionId: 'human_session_b', state: 'UT', layer: 'ut-pou' }),
      eventRequest(
        { event: 'search', sessionId: 'bot_session_xx', state: 'CO' },
        { headers: { Origin: SITE, 'User-Agent': 'AhrefsBot/7.0' } },
      ),
      eventRequest(
        { event: 'search', sessionId: 'own_session_xx', state: 'WY' },
        { headers: { Origin: SITE, 'CF-Connecting-IP': '2a09:bac0::9', 'User-Agent': 'Mozilla/5.0 Chrome/131.0.0.0' } },
      ),
    ]
    for (const request of posts) {
      const response = await handleRequest(request, env, { eventStore: store, now: () => now })
      expect(response.status).toBe(204)
    }

    const unauthorized = await handleRequest(
      new Request('https://api.openlandrecords.org/events/summary?days=1'),
      env,
      { eventStore: store, now: () => now },
    )
    expect(unauthorized.status).toBe(401)

    const summaryResponse = await handleRequest(
      new Request('https://api.openlandrecords.org/events/summary?days=1', {
        headers: { Authorization: 'Bearer digest-token', Accept: 'application/json' },
      }),
      env,
      { eventStore: store, now: () => now },
    )
    expect(summaryResponse.status).toBe(200)
    const summary = await summaryResponse.json() as ReturnType<typeof aggregateTraffic>
    expect(summary.humanSessions).toBe(2)
    expect(summary.interactiveSessions).toBe(2)
    expect(summary.parcelClicks).toBe(1)
    expect(summary.waterRightClicks).toBe(1)
    expect(summary.excluded).toEqual({ bots: 1, own: 1 })
    expect(summary.topStates[0]).toEqual({ key: 'CO', count: 3 })
    expect(JSON.stringify(summary)).not.toContain('digest-token')
    expect(JSON.stringify(summary)).not.toMatch(/2605:59ca|2a09:bac/)
  })
})
