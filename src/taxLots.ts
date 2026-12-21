/** Open public tax-lot / assessor attributes. Mailing addresses, phones, and
 * emails stay out. Coverage notes stay honest when a state is geometry-only
 * or county-gated.
 */

import { liveParcelSource, parseLiveParcel } from './liveLayers'

export const TAX_LOTS_LAYER_ID = 'tax-lots'
export const TAX_LOTS_MIN_ZOOM = 13

export type TaxLotCoverage = 'attributes' | 'county-gated' | 'geometry' | 'none'

export interface TaxLotSource {
  state: string
  coverage: TaxLotCoverage
  queryUrl: string | null
  attribution: string
  note: string
  outFields: string
  omitRecordCount?: boolean
}

export interface TaxLotRecord {
  pid: string
  acres: string
  owner: string
  situs: string
  county: string
  landValue: string
  improvementValue: string
  assessedValue: string
  taxClass: string
  href: string
  coverage: TaxLotCoverage
  note: string
}

const SOURCES: Record<string, TaxLotSource> = {
  ID: {
    state: 'ID',
    coverage: 'county-gated',
    queryUrl: 'https://services1.arcgis.com/CNPdEkvnGl65jCX8/ArcGIS/rest/services/Public_Idaho_Parcels_/FeatureServer/7',
    attribution: 'Idaho counties and the Idaho Office of Information Technology Services',
    note: 'Idaho tax lots come from participating counties on the ITS Parcels Public layer. Coverage is not statewide.',
    outFields: 'PARCEL_ID,OWNER1,OWNER2,ASR_ACRES,VAL_LAND,VAL_IMPVTS,VAL_TOTAL,ASR_CATS,SITE_ADD,County,WEBSITE',
  },
  MT: {
    state: 'MT',
    coverage: 'attributes',
    queryUrl: 'https://gisservice.mt.gov/ArcGIS/rest/services/msdi_cadastral_map_v1/MapServer/1',
    attribution: 'Montana State Library and Department of Revenue',
    note: 'Montana Cadastral publishes parcel id, acres, owner, land and improvement values, and property type.',
    outFields: 'PARCELID,OwnerName,TotalAcres,TotalLandValue,TotalBuildingValue,TotalValue,PropType,CountyName,AddressLine1,AssessmentCode',
  },
  UT: {
    state: 'UT',
    coverage: 'attributes',
    queryUrl: 'https://services1.arcgis.com/99lidPhWCzftIe9K/ArcGIS/rest/services/Parcels_Utah_LIR/FeatureServer/0',
    attribution: 'Utah Geospatial Resource Center',
    note: 'Utah Land Information Records publish parcel id, acres, market values, and property class where the county shares them. Owner names are not on this service.',
    outFields: 'PARCEL_ID,PARCEL_ACRES,LAND_MKT_VALUE,TOTAL_MKT_VALUE,PROP_CLASS,COUNTY_NAME,PARCEL_ADD,ASSESSOR_SRC',
  },
  CO: {
    state: 'CO',
    coverage: 'county-gated',
    queryUrl: 'https://gis.colorado.gov/public/rest/services/Address_and_Parcel/Colorado_Public_Parcels/FeatureServer/0',
    attribution: 'Colorado Governor\'s Office of Information Technology',
    note: 'Colorado Public Parcels cover most counties. Twenty counties are absent from the aggregate. Land and improvement values are not split on this service; appraised and assessed totals are.',
    outFields: 'parcel_id,owner,owner2,landAcres,apprValTot,asedValTot,landUseDsc,landUseCde,countyName,situsAdd,URL',
  },
  OR: {
    state: 'OR',
    coverage: 'county-gated',
    queryUrl: 'https://gis.wrd.state.or.us/server/rest/services/tax/Tax_Lots_Public_Query_WGS84/FeatureServer/2',
    attribution: 'Oregon Water Resources Department and participating counties',
    note: 'Oregon tax lots are published only for counties with a viewing agreement. The public query has MapTaxlot, acres, and situs. Owner names and assessed values are not on that service.',
    outFields: 'maptaxlot,taxlot,taxlot_acre,county_name,site_address',
  },
  WA: {
    state: 'WA',
    coverage: 'attributes',
    queryUrl: 'https://services.arcgis.com/jsIt88o09Q0r1j8h/arcgis/rest/services/Current_Parcels/FeatureServer/0',
    attribution: 'Washington Technology Solutions (WaTech)',
    note: 'Washington Current Parcels publish parcel id, land and building values, land-use code, and situs. Owner names sit behind a state account and are omitted.',
    outFields: 'PARCEL_ID_NR,COUNTY_NM,VALUE_LAND,VALUE_BLDG,LANDUSE_CD,SITUS_ADDRESS,DATA_LINK',
  },
  WY: {
    state: 'WY',
    coverage: 'attributes',
    queryUrl: 'https://gis2.statelands.wyo.gov/arcgis/rest/services/basesde/Parcels2024/FeatureServer/0',
    attribution: 'Wyoming Office of State Lands and Investments',
    note: 'Wyoming statewide parcels publish parcel number, acres, owner, actual value, and assessed value. Land and improvement values are not split on this service.',
    outFields: 'parcelnb,ownername1,ownername2,landgrossa,actualvalu,assessedva,jurisdicti,locationad',
  },
  AZ: {
    state: 'AZ',
    coverage: 'geometry',
    queryUrl: 'https://azgeo.az.gov/arcgis/rest/services/TerraSystems/AZParcelFeatures/FeatureServer/0',
    attribution: 'AZGeo / Arizona State Land Department cache',
    note: 'Arizona tax lots on this map are geometry and parcel number only. The AZGeo cache has no owner-name or assessed-value columns.',
    outFields: 'AZ_APN,AZ_PlaceName,AZ_Address',
  },
  NV: {
    state: 'NV',
    coverage: 'attributes',
    queryUrl: 'https://gis.dot.nv.gov/agsphs/rest/services/Reference/Statewide_Parcels/MapServer/0',
    attribution: 'Nevada Department of Transportation',
    note: 'Nevada statewide parcels publish parcel number, owner, acres, county, and situs from the Department of Transportation compilation dated 2018-12-31.',
    outFields: 'APN,OwnerName,Acres,County,SiteAddress',
  },
  NM: {
    state: 'NM',
    coverage: 'none',
    queryUrl: null,
    attribution: '',
    note: 'New Mexico has no clean public statewide parcel service. County rolls stay with the county offices.',
    outFields: '',
  },
  CA: {
    state: 'CA',
    coverage: 'geometry',
    queryUrl: 'https://gis.water.ca.gov/arcgis/rest/services/Planning/i15_Parcels_Assessor_Lightbox/MapServer/0',
    attribution: 'California Department of Water Resources',
    note: 'California assessor parcels publish parcel number, county, and situs. Owner names are absent from this public Department of Water Resources layer.',
    outFields: 'PARCEL_APN,TAXAPN,COUNTYNAME,SITE_ADDR',
  },
}

const PII_KEY = /(mail|phone|email|owner_?add|ownadd|mailaddres|mailcity|mailstate|mailzip|owner_city|owner_address)/i

export function taxLotSource(state: string): TaxLotSource {
  if (SOURCES[state]) return SOURCES[state]
  const live = liveParcelSource(state)
  if (live) {
    const coverage: TaxLotCoverage = live.state === 'VA' || live.state === 'PA' || live.state === 'IN' || live.state === 'OH' || live.state === 'DE' || live.state === 'NH'
      ? 'geometry'
      : live.state === 'MN' || live.state === 'NY' || live.state === 'ME' || live.state === 'TN'
        ? 'county-gated'
        : 'attributes'
    return {
      state,
      coverage,
      queryUrl: live.queryUrl,
      attribution: live.attribution,
      note: live.note,
      outFields: live.outFields,
      omitRecordCount: live.omitRecordCount,
    }
  }
  return {
    state,
    coverage: 'none',
    queryUrl: null,
    attribution: '',
    note: 'Federal layers active; state parcel/water feed coming soon',
    outFields: '',
  }
}

export function taxLotCoverageNote(state: string): string {
  return taxLotSource(state).note
}

function text(value: unknown): string {
  if (value == null) return ''
  return String(value).replace(/\s+/g, ' ').trim()
}

function money(value: unknown): string {
  if (value == null || value === '') return ''
  const n = Number(String(value).replace(/[$,]/g, ''))
  if (!Number.isFinite(n) || n <= 0) return ''
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

function acres(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return ''
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function https(value: unknown): string {
  const href = text(value)
  return href.startsWith('https://') ? href : ''
}

function joinOwner(...parts: unknown[]): string {
  const kept: string[] = []
  for (const part of parts) {
    const name = text(part)
    if (name && !kept.includes(name)) kept.push(name)
  }
  return kept.join('; ')
}

function dropPii(attrs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(attrs)) {
    if (PII_KEY.test(key)) continue
    out[key] = value
  }
  return out
}

function improvementFromUtah(land: unknown, total: unknown): string {
  const landN = Number(land)
  const totalN = Number(total)
  if (!Number.isFinite(landN) || !Number.isFinite(totalN) || totalN <= landN) return ''
  return money(totalN - landN)
}

/** Map a public cadastral feature to the fields the popup and dossier show. */
export function parseTaxLot(state: string, raw: Record<string, unknown> | null | undefined): TaxLotRecord | null {
  if (!raw) return null
  const source = taxLotSource(state)
  const attrs = dropPii(raw)
  const record: TaxLotRecord = {
    pid: '',
    acres: '',
    owner: '',
    situs: '',
    county: '',
    landValue: '',
    improvementValue: '',
    assessedValue: '',
    taxClass: '',
    href: '',
    coverage: source.coverage,
    note: source.note,
  }
  if (state === 'ID') {
    record.pid = text(attrs.PARCEL_ID)
    record.owner = joinOwner(attrs.OWNER1, attrs.OWNER2)
    record.acres = acres(attrs.ASR_ACRES)
    record.landValue = money(attrs.VAL_LAND)
    record.improvementValue = money(attrs.VAL_IMPVTS)
    record.assessedValue = money(attrs.VAL_TOTAL)
    record.taxClass = text(attrs.ASR_CATS)
    record.situs = text(attrs.SITE_ADD)
    record.county = text(attrs.County)
    record.href = https(attrs.WEBSITE)
  } else if (state === 'MT') {
    record.pid = text(attrs.PARCELID)
    record.owner = text(attrs.OwnerName)
    record.acres = acres(attrs.TotalAcres)
    record.landValue = money(attrs.TotalLandValue)
    record.improvementValue = money(attrs.TotalBuildingValue)
    record.assessedValue = money(attrs.TotalValue)
    record.taxClass = text(attrs.PropType)
    record.situs = text(attrs.AddressLine1)
    record.county = text(attrs.CountyName)
  } else if (state === 'UT') {
    record.pid = text(attrs.PARCEL_ID)
    record.acres = acres(attrs.PARCEL_ACRES)
    record.landValue = money(attrs.LAND_MKT_VALUE)
    record.improvementValue = improvementFromUtah(attrs.LAND_MKT_VALUE, attrs.TOTAL_MKT_VALUE)
    record.assessedValue = money(attrs.TOTAL_MKT_VALUE)
    record.taxClass = text(attrs.PROP_CLASS)
    record.situs = text(attrs.PARCEL_ADD)
    record.county = text(attrs.COUNTY_NAME)
    record.href = https(attrs.ASSESSOR_SRC)
  } else if (state === 'CO') {
    record.pid = text(attrs.parcel_id)
    record.owner = joinOwner(attrs.owner, attrs.owner2)
    record.acres = acres(attrs.landAcres)
    record.assessedValue = money(attrs.asedValTot) || money(attrs.apprValTot)
    record.landValue = money(attrs.apprValTot)
    record.taxClass = text(attrs.landUseDsc) || text(attrs.landUseCde)
    record.situs = text(attrs.situsAdd)
    record.county = text(attrs.countyName)
    record.href = https(attrs.URL)
  } else if (state === 'OR') {
    record.pid = text(attrs.maptaxlot) || text(attrs.taxlot)
    record.acres = acres(attrs.taxlot_acre)
    record.situs = text(attrs.site_address)
    record.county = text(attrs.county_name)
  } else if (state === 'WA') {
    record.pid = text(attrs.PARCEL_ID_NR)
    record.landValue = money(attrs.VALUE_LAND)
    record.improvementValue = money(attrs.VALUE_BLDG)
    const land = Number(attrs.VALUE_LAND)
    const bldg = Number(attrs.VALUE_BLDG)
    if (Number.isFinite(land) || Number.isFinite(bldg)) {
      record.assessedValue = money((Number.isFinite(land) ? land : 0) + (Number.isFinite(bldg) ? bldg : 0))
    }
    record.taxClass = text(attrs.LANDUSE_CD)
    record.situs = text(attrs.SITUS_ADDRESS)
    record.county = text(attrs.COUNTY_NM)
    record.href = https(attrs.DATA_LINK)
  } else if (state === 'WY') {
    record.pid = text(attrs.parcelnb)
    record.owner = joinOwner(attrs.ownername1, attrs.ownername2)
    record.acres = acres(attrs.landgrossa)
    record.landValue = money(attrs.actualvalu)
    record.assessedValue = money(attrs.assessedva)
    record.situs = text(attrs.locationad)
    record.county = text(attrs.jurisdicti)
  } else if (state === 'AZ') {
    record.pid = text(attrs.AZ_APN)
    record.situs = text(attrs.AZ_Address)
    record.county = text(attrs.AZ_PlaceName)
  } else if (state === 'NV') {
    record.pid = text(attrs.APN)
    record.owner = text(attrs.OwnerName)
    record.acres = acres(attrs.Acres)
    record.situs = text(attrs.SiteAddress)
    record.county = text(attrs.County)
  } else if (state === 'CA') {
    record.pid = text(attrs.PARCEL_APN) || text(attrs.TAXAPN)
    record.situs = text(attrs.SITE_ADDR)
    record.county = text(attrs.COUNTYNAME)
  } else {
    const live = parseLiveParcel(state, attrs)
    if (live) {
      record.pid = live.pid
      record.owner = live.owner
      record.acres = live.acres
      record.situs = live.situs
      record.county = live.county
    }
    if (state === 'NE') {
      record.landValue = money(attrs.Land_Value)
      record.improvementValue = money(attrs.Improvements_Value)
      record.assessedValue = money(attrs.Total_Assessed_Value)
    } else if (state === 'WI') {
      record.landValue = money(attrs.LNDVALUE)
      record.improvementValue = money(attrs.IMPVALUE)
      record.assessedValue = money(attrs.CNTASSDVALUE)
    } else if (state === 'MN') {
      record.landValue = money(attrs.emv_land)
      record.improvementValue = money(attrs.emv_bldg)
      record.assessedValue = money(attrs.emv_total)
    } else if (state === 'NC') {
      record.landValue = money(attrs.landval)
      record.improvementValue = money(attrs.improvval)
      record.assessedValue = money(attrs.parval)
    } else if (state === 'NY') {
      record.assessedValue = money(attrs.TOTAL_AV)
    } else if (state === 'NJ') {
      record.landValue = money(attrs.LAND_VAL)
      record.improvementValue = money(attrs.IMPRVT_VAL)
      record.assessedValue = money(attrs.NET_VALUE)
      record.taxClass = text(attrs.PROP_CLASS)
    } else if (state === 'MD') {
      record.landValue = money(attrs.NFMLNDVL)
      record.improvementValue = money(attrs.NFMIMPVL)
      record.assessedValue = money(attrs.NFMTTLVL)
      record.taxClass = text(attrs.ZONING) || text(attrs.DESCLU)
    } else if (state === 'MA') {
      record.landValue = money(attrs.LAND_VAL)
      record.improvementValue = money(attrs.BLDG_VAL)
      record.assessedValue = money(attrs.TOTAL_VAL)
      record.taxClass = text(attrs.USE_CODE) || text(attrs.ZONING)
    } else if (state === 'VT') {
      record.assessedValue = money(attrs.REAL_FLV)
    } else if (state === 'CT') {
      record.landValue = money(attrs.Assessed_Land)
      record.improvementValue = money(attrs.Assessed_Building)
      record.assessedValue = money(attrs.Assessed_Total)
    } else if (state === 'FL') {
      record.landValue = money(attrs.LND_VAL)
      record.assessedValue = money(attrs.AV_SD) || money(attrs.JV)
    } else if (state === 'AR') {
      record.landValue = money(attrs.landvalue)
      record.improvementValue = money(attrs.impvalue)
      record.assessedValue = money(attrs.totalvalue)
    }
  }
  if (!record.pid && !record.owner && !record.acres && !record.assessedValue && !record.situs) return null
  return record
}

export function taxLotRows(record: TaxLotRecord): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = []
  const add = (label: string, value: string) => {
    if (value) rows.push({ label, value })
  }
  add('Parcel ID', record.pid)
  add('Owner', record.owner)
  add('Acres', record.acres)
  add('Land value', record.landValue)
  add('Improvement value', record.improvementValue)
  add('Assessed value', record.assessedValue)
  add('Tax class', record.taxClass)
  add('Situs', record.situs)
  add('County', record.county)
  return rows
}

export function taxLotSpotDetail(record: TaxLotRecord): string {
  return [
    record.pid ? `Parcel ${record.pid}` : '',
    record.acres ? `${record.acres} acres` : '',
    record.assessedValue ? `assessed ${record.assessedValue}` : '',
    record.taxClass,
  ].filter(Boolean).join(' · ')
}

function envelopeParams(west: number, south: number, east: number, north: number, fields: string, geometry: boolean, omitRecordCount: boolean): URLSearchParams {
  const params = new URLSearchParams({
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: fields,
    returnGeometry: geometry ? 'true' : 'false',
    outSR: '4326',
    f: 'json',
  })
  if (!omitRecordCount) params.set('resultRecordCount', '800')
  return params
}

export function taxLotViewUrl(state: string, west: number, south: number, east: number, north: number): string | null {
  const source = taxLotSource(state)
  if (!source.queryUrl) return null
  return `${source.queryUrl}/query?${envelopeParams(west, south, east, north, source.outFields, true, Boolean(source.omitRecordCount)).toString()}`
}

export function taxLotPointUrl(state: string, lng: number, lat: number): string | null {
  const source = taxLotSource(state)
  if (!source.queryUrl) return null
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: source.outFields,
    returnGeometry: 'false',
    f: 'json',
  })
  if (!source.omitRecordCount) params.set('resultRecordCount', '5')
  return `${source.queryUrl}/query?${params.toString()}`
}

function asFeatures(payload: unknown): Array<{ attributes?: Record<string, unknown>; geometry?: { rings?: number[][][] } }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as Array<{ attributes?: Record<string, unknown>; geometry?: { rings?: number[][][] } }> : []
}

export function taxLotFromPayload(state: string, payload: unknown): TaxLotRecord | null {
  for (const feature of asFeatures(payload)) {
    const record = parseTaxLot(state, feature.attributes || {})
    if (record) return record
  }
  return null
}

export function taxLotsToGeoJSON(state: string, payload: unknown): { type: 'FeatureCollection'; features: Array<Record<string, unknown>> } {
  const features: Array<Record<string, unknown>> = []
  for (const feature of asFeatures(payload)) {
    const rings = feature.geometry?.rings
    if (!rings?.length) continue
    const record = parseTaxLot(state, feature.attributes || {})
    if (!record) continue
    features.push({
      type: 'Feature',
      properties: {
        pid: record.pid,
        o: record.owner,
        ac: record.acres,
        cty: record.county,
        situs: record.situs,
        land: record.landValue,
        imp: record.improvementValue,
        assessed: record.assessedValue,
        taxClass: record.taxClass,
        doc: record.href,
        note: record.note,
      },
      geometry: { type: 'Polygon', coordinates: rings },
    })
  }
  return { type: 'FeatureCollection', features }
}

export function taxLotRecordFromProperties(props: Record<string, unknown>, state: string): TaxLotRecord {
  return {
    pid: text(props.pid),
    acres: text(props.ac),
    owner: text(props.o),
    situs: text(props.situs),
    county: text(props.cty),
    landValue: text(props.land),
    improvementValue: text(props.imp),
    assessedValue: text(props.assessed),
    taxClass: text(props.taxClass),
    href: https(props.doc),
    coverage: taxLotSource(state).coverage,
    note: text(props.note) || taxLotCoverageNote(state),
  }
}
