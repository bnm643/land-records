import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  affectedSummary,
  basinLabel,
  buildDataset,
  callStatus,
  callingRightLabel,
  collectWdids,
  dedupeRecords,
  districtFromWdid,
  geocodeCall,
  isoDate,
  mapCallRecord,
  padWdid,
  recentStartDate,
  validateDataset,
  validateRecord,
} from '../scripts/collect-curtailment-co.mjs'

const call = {
  callNumber: 39869,
  callType: 'CALL',
  dateTimeSet: '2026-12-01T08:00:00-07:00',
  dateTimeReleased: null,
  waterSourceName: 'SOUTH PLATTE RIVER',
  locationWdid: '0100687',
  locationStructureName: 'NORTH STERLING CANAL',
  priorityWdid: '0100687',
  priorityStructureName: 'NORTH STERLING CANAL',
  priorityDate: '1922-01-05T00:00:00-07:00',
  priorityNumber: '123',
  boundingWdid: null,
  boundingStructureName: null,
  setComments: '- AFFECTS DISTRICTS 1',
  division: 1,
  locationStructureLatitude: 40.352467,
  locationStructureLongitude: -103.540766,
  moreInformation: 'https://dwr.state.co.us/Tools/AdministrativeCalls/39869',
}

const structure = {
  wdid: '0100687',
  structureName: 'NORTH STERLING CANAL',
  waterSource: 'SOUTH PLATTE RIVER',
  division: 1,
  waterDistrict: 1,
  latdecdeg: 40.352467,
  longdecdeg: -103.540766,
}

const divisions = new Map([[1, 'South Platte']])
const districts = new Map([[1, 'South Platte: Greeley to Balzac']])
const structures = new Map([['0100687', structure]])

describe('Colorado DWR curtailment mapping', () => {
  it('keeps DWR calendar dates and pads WDIDs without inventing values', () => {
    expect(isoDate('1922-01-05T00:00:00-07:00')).toBe('1922-01-05')
    expect(isoDate('2026-12-01T08:00:00-07:00')).toBe('2026-12-01')
    expect(isoDate('')).toBeNull()
    expect(isoDate('soon')).toBeNull()
    expect(padWdid('100687')).toBe('0100687')
    expect(districtFromWdid('0100687')).toBe(1)
    expect(districtFromWdid('')).toBeNull()
  })

  it('geocodes the calling structure from the official structures row', () => {
    const geo = geocodeCall(call, structures)
    expect(geo?.source).toBe('structures')
    expect(geo?.coords).toEqual([-103.540766, 40.352467])
    expect(geocodeCall({
      ...call,
      locationWdid: '9999999',
      priorityWdid: '9999998',
      locationStructureLatitude: null,
      locationStructureLongitude: null,
    }, structures)).toBeNull()
  })

  it('does not keep a guessed coordinate outside Colorado', () => {
    const geo = geocodeCall(
      { ...call, locationStructureLatitude: 0, locationStructureLongitude: 0 },
      new Map([['0100687', { ...structure, latdecdeg: 0, longdecdeg: 0 }]]),
    )
    expect(geo).toBeNull()
  })

  it('maps an active South Platte call onto the shared curtailment schema', () => {
    const record = mapCallRecord(call, { structures, divisions, districts })
    expect(record).toMatchObject({
      id: 'co-dwr-call-39869',
      state: 'CO',
      basin: 'Division 1 South Platte / District 1 South Platte: Greeley to Balzac / SOUTH PLATTE RIVER',
      title: 'South Platte River call by NORTH STERLING CANAL',
      kind: 'priority_call',
      status: 'active',
      priorityCutoff: '1922-01-05',
      effectiveDate: '2026-12-01',
      callingRight: 'NORTH STERLING CANAL (WDID 0100687); priority 1922-01-05; priority no. 123',
      agency: 'Colorado DWR',
      sourceUrl: 'https://dwr.state.co.us/Tools/AdministrativeCalls/39869',
      waterRightIds: ['0100687'],
      geometry: { type: 'Point', coordinates: [-103.540766, 40.352467] },
      centroid: [-103.540766, 40.352467],
    })
    expect(record?.affectedSummary).toContain('South Platte River is under a call by NORTH STERLING CANAL')
    expect(record?.affectedSummary).toContain('curtailing rights junior to 1922-01-05')
    expect(record?.affectedSummary).toContain('headwaters of the basin')
    expect(record?.affectedSummary).not.toContain('..')
    expect(validateRecord(record)).toEqual([])
  })

  it('marks a released call historical and keeps the official release date in the summary', () => {
    const released = {
      ...call,
      callNumber: 39863,
      dateTimeReleased: '2026-12-01T08:00:00-07:00',
    }
    expect(callStatus(released)).toBe('historical')
    const record = mapCallRecord(released, { structures, divisions, districts })
    expect(record?.status).toBe('historical')
    expect(record?.affectedSummary).toContain('Released 2026-12-01')
  })

  it('describes a bounded call using the official upper terminus', () => {
    const bounded = {
      ...call,
      boundingWdid: '2500505',
      boundingStructureName: 'ARTHUR YOUNG D',
      waterSourceName: 'SAN LUIS CREEK',
      locationStructureName: 'STEEL D 2',
      priorityStructureName: 'HALL D 1',
    }
    expect(affectedSummary(bounded, 'Division 3 Rio Grande')).toContain(
      'from STEEL D 2 upstream to ARTHUR YOUNG D',
    )
    expect(callingRightLabel(bounded)).toContain('HALL D 1')
    expect(basinLabel(bounded, { ...structure, division: 3, waterDistrict: 25, waterSource: 'SAN LUIS CREEK' }, new Map([[3, 'Rio Grande']]), new Map([[25, 'San Luis Creek']]))).toContain('District 25')
  })

  it('skips a call that has no official coordinates', () => {
    expect(mapCallRecord({
      ...call,
      locationWdid: '',
      priorityWdid: '',
      locationStructureLatitude: null,
      locationStructureLongitude: null,
    }, { structures: new Map(), divisions, districts })).toBeNull()
  })

  it('deduplicates by call id and prefers the active row', () => {
    const active = mapCallRecord(call, { structures, divisions, districts })
    const historical = mapCallRecord({ ...call, dateTimeReleased: '2026-12-04T08:00:00-07:00' }, { structures, divisions, districts })
    const records = dedupeRecords([historical!, active!])
    expect(records).toHaveLength(1)
    expect(records[0].status).toBe('active')
  })

  it('collects unique WDIDs for structure geocoding', () => {
    expect(collectWdids([
      call,
      { ...call, locationWdid: '0100687', priorityWdid: '0100503', boundingWdid: '0803983' },
    ])).toEqual(['0100503', '0100687', '0803983'])
  })

  it('builds a 90-day recent window in DWR month/day/year form', () => {
    expect(recentStartDate(new Date('2026-12-20T05:39:00Z'), 90)).toBe('09/21/2026')
  })
})

describe('published curtailment-co.json', () => {
  const file = new URL('../public/data/curtailment-co.json', import.meta.url)

  it('is compact, official, and schema-valid', () => {
    const bytes = statSync(file).size
    expect(bytes).toBeGreaterThan(100)
    expect(bytes).toBeLessThan(2 * 1024 * 1024)
    const dataset = JSON.parse(readFileSync(file, 'utf8'))
    expect(validateDataset(dataset)).toEqual([])
    expect(dataset.sources[0]).toEqual({
      name: 'Colorado Division of Water Resources (DWR)',
      url: 'https://dwr.state.co.us/Rest/GET/Help',
    })
    expect(dataset.records.length).toBeGreaterThan(0)
    expect(dataset.records.some((record: { status: string }) => record.status === 'active')).toBe(true)
    const rebuilt = buildDataset(dataset.records, dataset.generatedAt)
    expect(rebuilt.records.map((record: { id: string }) => record.id)).toEqual(dataset.records.map((record: { id: string }) => record.id))
    for (const record of dataset.records) {
      expect(record.sourceUrl).toMatch(/^https:\/\/dwr\.state\.co\.us\/Tools\/AdministrativeCalls\/\d+$/)
      expect(record.centroid).toEqual(record.geometry.coordinates)
      expect(record.priorityCutoff).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })
})
