/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  createWaypoint,
  emptyWaypointState,
  insertWaypoint,
  saveWaypointState,
  waypointsToGeoJSON,
  waypointsToGpx,
} from './waypoints'
import {
  TEMP_CLICK_PIN_SAVED,
  clearTempClickPin,
  defaultTempPinTitle,
  markTempClickPinSaved,
  placeTempClickPin,
  tempClickPinElement,
  tempClickPinSvg,
} from './tempClickPin'

const GALLATIN = { lat: 45.6770, lng: -111.0429 }
const BOZEMAN_EDGE = { lat: 45.6794, lng: -111.0381 }

describe('temporary click pin state', () => {
  it('drops a pin at the clicked Gallatin County coordinate', () => {
    expect(placeTempClickPin(GALLATIN.lat, GALLATIN.lng)).toEqual({
      lat: 45.677,
      lng: -111.0429,
      savedId: null,
    })
  })

  it('moves the temporary pin when the map is clicked again', () => {
    const first = placeTempClickPin(GALLATIN.lat, GALLATIN.lng)
    const moved = placeTempClickPin(BOZEMAN_EDGE.lat, BOZEMAN_EDGE.lng)
    expect(first?.lat).toBe(45.677)
    expect(moved).toEqual({ lat: 45.6794, lng: -111.0381, savedId: null })
  })

  it('clears the temporary pin when What\'s here closes', () => {
    const pin = placeTempClickPin(GALLATIN.lat, GALLATIN.lng)
    expect(clearTempClickPin(pin)).toBeNull()
    const saved = pin ? markTempClickPinSaved(pin, 'wp-saved-1') : null
    expect(saved?.savedId).toBe('wp-saved-1')
    expect(clearTempClickPin(saved)).toBeNull()
  })

  it('rejects a coordinate that cannot sit on the map', () => {
    expect(placeTempClickPin(120, GALLATIN.lng)).toBeNull()
    expect(placeTempClickPin(GALLATIN.lat, Number.NaN)).toBeNull()
  })
})

describe('temporary pin names and marker', () => {
  it('prefers parcel owner, then road, then place, then coordinates', () => {
    expect(defaultTempPinTitle({
      ...GALLATIN,
      owner: 'Gallatin Valley Ranch',
      road: 'Sourdough Rd',
      place: 'Bozeman',
    })).toBe('Gallatin Valley Ranch')
    expect(defaultTempPinTitle({
      ...GALLATIN,
      road: 'Sourdough Rd',
      place: 'Bozeman',
    })).toBe('Sourdough Rd')
    expect(defaultTempPinTitle({ ...GALLATIN, place: 'Bozeman' })).toBe('Bozeman')
    expect(defaultTempPinTitle({ ...GALLATIN, place: '45.67700, -111.04290' })).toBe('45.677000, -111.042900')
  })

  it('draws a high-contrast amber and blue drop pin', () => {
    const svg = tempClickPinSvg()
    expect(svg).toContain('#f59e0b')
    expect(svg).toContain('#1d4ed8')
    expect(svg).toContain('#0f172a')
    const el = tempClickPinElement()
    expect(el.className).toBe('temp-click-pin')
    expect(el.querySelector('.temp-click-pin-pulse')).toBeTruthy()
    expect(el.querySelector('svg')).toBeTruthy()
  })
})

describe('saving a temporary pin into Field tools waypoints', () => {
  it('inserts the pin into the existing waypoint list used for GPX and GeoJSON', () => {
    const pin = placeTempClickPin(GALLATIN.lat, GALLATIN.lng)
    if (!pin) throw new Error('expected a temporary pin')
    const created = createWaypoint({
      lat: pin.lat,
      lng: pin.lng,
      title: defaultTempPinTitle({ ...pin, owner: 'Gallatin Valley Ranch' }),
      notes: 'Saved from What\'s here',
      category: 'custom',
      color: '#f59e0b',
    })
    if (!created) throw new Error('expected a waypoint')
    const next = insertWaypoint(emptyWaypointState(), created)
    const saved = markTempClickPinSaved(pin, created.id)
    expect(saved.savedId).toBe(created.id)
    expect(next.waypoints).toHaveLength(1)
    expect(next.waypoints[0]).toMatchObject({
      lat: 45.677,
      lng: -111.0429,
      title: 'Gallatin Valley Ranch',
      category: 'custom',
    })
    expect(saveWaypointState(next)).toContain('Gallatin Valley Ranch')
    expect(waypointsToGpx(next.waypoints)).toContain('lat="45.677000"')
    expect(waypointsToGpx(next.waypoints)).toContain('lon="-111.042900"')
    const geo = waypointsToGeoJSON(next.waypoints)
    expect(geo.features[0]?.geometry.coordinates).toEqual([-111.0429, 45.677])
    expect(TEMP_CLICK_PIN_SAVED).toBe('Saved pin')
  })
})

describe('What\'s here Save pin wiring', () => {
  const app = readFileSync('src/publicApp.ts', 'utf8')
  const htmlStart = app.indexOf('id="details-actions"') >= 0
    ? app.indexOf('class="details-actions"')
    : app.indexOf('details-actions')
  const actions = app.slice(htmlStart, htmlStart + 700)

  it('adds Save pin beside Copy summary and Print / Save PDF', () => {
    expect(actions).toContain('id="save-pin"')
    expect(actions).toContain('Save pin')
    expect(actions).toContain('id="copy-summary"')
    expect(actions).toContain('Print / Save PDF')
  })

  it('drops the temporary pin from openSpotReport and clears it when the panel closes', () => {
    expect(app).toContain('placeTempClickPin(')
    expect(app).toContain('drawTempClickPin()')
    expect(app).toContain('function closeDetails()')
    const close = app.slice(app.indexOf('function closeDetails()'), app.indexOf('function closeDetails()') + 700)
    expect(close).toContain('clearTempClickPinMarker()')
    expect(app).toContain('saveTempClickPin()')
    expect(app).toContain("TEMP_CLICK_PIN_SAVED")
    expect(app).toContain('insertWaypoint(waypointState, created)')
    expect(app).toContain("document.getElementById('field-tools')")
  })
})
