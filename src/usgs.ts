/** Live USGS Water Data OGC API (CORS-enabled). Legacy NWIS RDB parsers stay for tests. */

const OGC_DAILY = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items'
const OGC_LATEST = 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/latest-continuous/items'

export function ogcMonitoringLocationId(siteNo: string): string {
  const site = siteNo.trim()
  return site.startsWith('USGS-') ? site : `USGS-${site}`
}

interface OgcFeatureCollection {
  features?: Array<{ properties?: Record<string, unknown> }>
  links?: Array<{ rel?: string; href?: string }>
  numberReturned?: number
}

/** Daily mean discharge (00060 / 00003) from an OGC items payload. */
export function parseDailyOgc(data: OgcFeatureCollection): DailyCfs[] {
  const out: DailyCfs[] = []
  for (const feature of data.features || []) {
    const props = feature.properties || {}
    const time = String(props.time || '')
    const year = parseInt(time.slice(0, 4), 10)
    const month = parseInt(time.slice(5, 7), 10)
    const day = parseInt(time.slice(8, 10), 10)
    const cfs = parseFloat(String(props.value))
    if (!isFinite(year) || !isFinite(month) || !isFinite(day) || !isFinite(cfs)) continue
    out.push({
      date: time.slice(0, 10),
      year,
      month,
      dayOfYear: dayOfYear(year, month, day),
      cfs: Math.max(0, cfs),
    })
  }
  return out
}

/** Latest continuous value (parameter 00060). */
export function parseLatestContinuousOgc(data: OgcFeatureCollection): InstantaneousCfs | null {
  const props = data.features?.[0]?.properties
  if (!props) return null
  const cfs = parseFloat(String(props.value))
  if (!isFinite(cfs)) return null
  const qualifiers = [props.approval_status, props.qualifier]
    .map(v => (v == null ? '' : String(v)))
    .filter(Boolean)
    .join(', ')
  return { cfs, dateTime: String(props.time || ''), qualifiers }
}

/** Complete calendar years (>= 300 daily values) from daily means. The OGC collections list has no annual-statistics collection. */
export function annualMeansFromDaily(days: DailyCfs[]): AnnualMean[] {
  return summarizeDailyByYear(days)
    .filter(row => !row.partialCoverage)
    .map(row => ({ year: row.year, cfs: row.calendarMeanCfs }))
}

export interface AnnualMean {
  year: number
  cfs: number
}

/** Per-calendar-year stats derived from NWIS daily mean values (00060, stat 00003). */
export interface YearFlowStats {
  year: number
  /** Mean of all daily values that year (dry days = 0). Honest calendar-year mean. */
  calendarMeanCfs: number
  daysWithData: number
  daysWithFlow: number
  irrigationMeanCfs: number
  irrigationDaysWithData: number
  irrigationDaysWithFlow: number
  /** USGS published annual mean when the statistics service reports that year. */
  publishedMeanCfs?: number
  /** Fewer than 300 daily values — annual mean may not represent a full water year. */
  partialCoverage: boolean
}

export interface GageFlowHistory {
  published: AnnualMean[]
  dailyByYear: YearFlowStats[]
}

const cache = new Map<string, Promise<AnnualMean[]>>()
const historyCache = new Map<string, Promise<GageFlowHistory>>()

/**
 * Annual mean discharge (cfs) per calendar year for a gage, full period of
 * record. Parses the RDB (tab-separated) format of the NWIS statistics
 * service; columns: agency_cd site_no parameter_cd ts_id loc_web_ds year_nu mean_va.
 */
export function fetchAnnualMeans(siteNo: string): Promise<AnnualMean[]> {
  let p = cache.get(siteNo)
  if (!p) {
    p = doFetch(siteNo)
    cache.set(siteNo, p)
  }
  return p
}

/** Parse NWIS statistics RDB (tab-separated) into year/cfs rows. Exported for tests. */
export function parseAnnualMeansRdb(text: string): AnnualMean[] {
  const out: AnnualMean[] = []
  let header: string[] | null = null
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue
    const cols = line.split('\t')
    if (!header) {
      header = cols
      continue
    }
    if (/^\d+[sn]$/.test(cols[0])) continue // column-width spec row
    const yearIdx = header.indexOf('year_nu')
    const meanIdx = header.indexOf('mean_va')
    if (yearIdx < 0 || meanIdx < 0) continue
    const year = parseInt(cols[yearIdx], 10)
    const cfs = parseFloat(cols[meanIdx])
    if (isFinite(year) && isFinite(cfs)) out.push({ year, cfs })
  }
  out.sort((a, b) => a.year - b.year)
  return out
}

const dailyRangeCache = new Map<string, Promise<DailyCfs[]>>()

async function fetchDailyRange(siteNo: string, start: string, end: string): Promise<DailyCfs[]> {
  const key = `${ogcMonitoringLocationId(siteNo)}|${start}|${end}`
  let pending = dailyRangeCache.get(key)
  if (!pending) {
    pending = loadDailyRange(siteNo, start, end)
    dailyRangeCache.set(key, pending)
  }
  return pending
}

async function loadDailyRange(siteNo: string, start: string, end: string): Promise<DailyCfs[]> {
  const loc = ogcMonitoringLocationId(siteNo)
  let url =
    `${OGC_DAILY}?f=json&monitoring_location_id=${encodeURIComponent(loc)}` +
    `&parameter_code=00060&statistic_id=00003&datetime=${start}/${end}&limit=10000`
  const out: DailyCfs[] = []
  for (let page = 0; page < 30 && url; page++) {
    const res = await fetch(url)
    if (!res.ok) {
      if (page === 0) throw new Error(`USGS daily: HTTP ${res.status}`)
      break
    }
    const data = (await res.json()) as OgcFeatureCollection
    const rows = parseDailyOgc(data)
    out.push(...rows)
    const next = data.links?.find(link => link.rel === 'next' && link.href)?.href
    if (!next || rows.length === 0) break
    url = next.includes('f=json') || next.includes('f=geojson')
      ? next
      : `${next}${next.includes('?') ? '&' : '?'}f=json`
  }
  return out
}

async function doFetch(siteNo: string): Promise<AnnualMean[]> {
  // Complete years only. A partial year (gage installed or removed mid-year)
  // is not an annual mean. A 0.0 value is a measured zero-flow year.
  // The OGC API has daily and latest-continuous collections, not the legacy
  // NWIS annual-statistics service.
  const days = await fetchDailyRange(siteNo, '1880-01-01', '2030-12-31')
  return annualMeansFromDaily(days)
}

/** Full gage history: published annual means + daily-derived calendar-year stats. */
export function fetchGageFlowHistory(siteNo: string): Promise<GageFlowHistory> {
  let p = historyCache.get(siteNo)
  if (!p) {
    p = Promise.all([fetchAnnualMeans(siteNo), fetchDailyYearSummaries(siteNo)]).then(
      ([published, dailyByYear]) => ({ published, dailyByYear }),
    )
    historyCache.set(siteNo, p)
  }
  return p
}

export interface DailyCfs {
  date: string
  year: number
  month: number
  dayOfYear: number
  cfs: number
}

/** Apr–Oct irrigation season (calendar months). */
export function isIrrigationMonth(month: number): boolean {
  return month >= 4 && month <= 10
}

function dayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 1)
  const at = Date.UTC(year, month - 1, day)
  return Math.floor((at - start) / 86400000) + 1
}

/** Parse NWIS daily-values RDB (00060) into dated CFS rows. Exported for tests. */
export function parseDailyDischargeRdb(text: string): DailyCfs[] {
  const out: DailyCfs[] = []
  let header: string[] | null = null
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue
    const cols = line.split('\t')
    if (!header) {
      header = cols
      continue
    }
    if (/^\d+[sn]$/.test(cols[0])) continue
    const dtIdx = header.indexOf('datetime')
    if (dtIdx < 0 || cols.length < dtIdx + 2) continue
    const dt = cols[dtIdx]
    const year = parseInt(dt.slice(0, 4), 10)
    const month = parseInt(dt.slice(5, 7), 10)
    const day = parseInt(dt.slice(8, 10), 10)
    if (!isFinite(year) || !isFinite(month) || !isFinite(day)) continue
    let cfs: number | null = null
    for (let i = dtIdx + 1; i < cols.length; i++) {
      if (cols[i].endsWith('_cd')) continue
      const v = parseFloat(cols[i])
      if (isFinite(v)) { cfs = v; break }
    }
    if (cfs == null) continue
    out.push({
      date: dt.slice(0, 10),
      year,
      month,
      dayOfYear: dayOfYear(year, month, day),
      cfs: Math.max(0, cfs),
    })
  }
  return out
}

export function summarizeDailyByYear(
  days: DailyCfs[],
  published: AnnualMean[] = [],
): YearFlowStats[] {
  const byYear = new Map<number, {
    sum: number; days: number; flowDays: number
    irrigSum: number; irrigDays: number; irrigFlowDays: number
  }>()
  for (const d of days) {
    let bucket = byYear.get(d.year)
    if (!bucket) {
      byYear.set(d.year, (bucket = {
        sum: 0, days: 0, flowDays: 0,
        irrigSum: 0, irrigDays: 0, irrigFlowDays: 0,
      }))
    }
    bucket.sum += d.cfs
    bucket.days++
    if (d.cfs > 0.01) bucket.flowDays++
    if (isIrrigationMonth(d.month)) {
      bucket.irrigSum += d.cfs
      bucket.irrigDays++
      if (d.cfs > 0.01) bucket.irrigFlowDays++
    }
  }
  const pubByYear = new Map(published.map(d => [d.year, d.cfs]))
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, b]) => ({
      year,
      calendarMeanCfs: b.days ? b.sum / b.days : 0,
      daysWithData: b.days,
      daysWithFlow: b.flowDays,
      irrigationMeanCfs: b.irrigDays ? b.irrigSum / b.irrigDays : 0,
      irrigationDaysWithData: b.irrigDays,
      irrigationDaysWithFlow: b.irrigFlowDays,
      publishedMeanCfs: pubByYear.get(year),
      partialCoverage: b.days < 300,
    }))
}

async function fetchDailyYearSummaries(siteNo: string): Promise<YearFlowStats[]> {
  try {
    const days = await fetchDailyRange(siteNo, '1880-01-01', '2030-12-31')
    const published = await fetchAnnualMeans(siteNo)
    return summarizeDailyByYear(days, published)
  } catch {
    return []
  }
}

const dailyYearCache = new Map<string, Promise<DailyCfs[]>>()

/** Daily mean CFS for one calendar year (NWIS startDT/endDT — not the full POR). */
export function fetchDailyYear(siteNo: string, year: number): Promise<DailyCfs[]> {
  const key = `${siteNo}:${year}`
  let p = dailyYearCache.get(key)
  if (!p) {
    p = fetchDailyRange(siteNo, `${year}-01-01`, `${year}-12-31`).catch(() => [])
    dailyYearCache.set(key, p)
  }
  return p
}
export function mergedYearSeries(
  history: GageFlowHistory,
): Array<{
  year: number
  cfs: number
  daysWithFlow?: number
  daysWithData?: number
  irrigationDaysWithFlow?: number
  irrigationMeanCfs?: number
  partial?: boolean
  source: 'published' | 'daily'
}> {
  const byYear = new Map<number, ReturnType<typeof mergedYearSeries>[0]>()
  for (const d of history.dailyByYear) {
    byYear.set(d.year, {
      year: d.year,
      cfs: d.calendarMeanCfs,
      daysWithFlow: d.daysWithFlow,
      daysWithData: d.daysWithData,
      irrigationDaysWithFlow: d.irrigationDaysWithFlow,
      irrigationMeanCfs: d.irrigationMeanCfs,
      partial: d.partialCoverage,
      source: 'daily',
    })
  }
  for (const p of history.published) {
    const prev = byYear.get(p.year)
    byYear.set(p.year, {
      year: p.year,
      cfs: p.cfs,
      daysWithFlow: prev?.daysWithFlow,
      daysWithData: prev?.daysWithData,
      irrigationDaysWithFlow: prev?.irrigationDaysWithFlow,
      irrigationMeanCfs: prev?.irrigationMeanCfs,
      partial: prev?.partial,
      source: 'published',
    })
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year)
}

/** Wet year = max Mackay (or yield) annual mean; recent = latest Arco-zero year since 2015. */
export function pickOverlayYears(
  yieldSeries: Array<{ year: number; cfs: number }>,
  remnantSeries: Array<{ year: number; cfs: number }>,
  zeroCfs = 0.5,
): { wetYear: number; recentYear: number } | null {
  if (!yieldSeries.length) return null
  const wet = yieldSeries.reduce((best, d) => (d.cfs > best.cfs ? d : best), yieldSeries[0])
  const remnantZeros = remnantSeries.filter(d => d.year >= 2015 && d.cfs <= zeroCfs)
  const recent = remnantZeros.length
    ? remnantZeros[remnantZeros.length - 1]
    : remnantSeries.length
      ? remnantSeries[remnantSeries.length - 1]
      : yieldSeries[yieldSeries.length - 1]
  return { wetYear: wet.year, recentYear: recent.year }
}

/** Convert a mean annual flow in cfs to acre-feet per year. */
export function cfsToAfPerYear(cfs: number): number {
  return cfs * 724.46
}

export interface InstantaneousCfs {
  cfs: number
  dateTime: string
  qualifiers: string
}

export interface ActiveStreamSite {
  site: string
  name: string
  lat: number
  lon: number
}

/** NWIS rejects a bbox value with more than 7 digits after the decimal. */
function bboxCoord(value: number): string {
  return value.toFixed(6)
}

/** Active NWIS stream sites that publish discharge (parameter 00060) inside a viewport. */
export function activeStreamSitesUrl(west: number, south: number, east: number, north: number): string {
  const params = new URLSearchParams({
    format: 'rdb',
    bBox: [west, south, east, north].map(bboxCoord).join(','),
    siteType: 'ST',
    siteStatus: 'active',
    parameterCd: '00060',
  })
  return `https://waterservices.usgs.gov/nwis/site/?${params.toString()}`
}

/** Site-service RDB rows. Comment lines and the column-width row are skipped. */
export function parseActiveStreamSites(text: string): ActiveStreamSite[] {
  let header: string[] | null = null
  const out: ActiveStreamSite[] = []
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const cols = line.split('\t')
    if (!header) {
      header = cols
      continue
    }
    if (/^\d+[sn]/.test(cols[0] || '')) continue
    const site = (cols[header.indexOf('site_no')] || '').trim()
    const lat = Number(cols[header.indexOf('dec_lat_va')])
    const lon = Number(cols[header.indexOf('dec_long_va')])
    if (!/^\d{7,}$/.test(site) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
    out.push({
      site,
      name: (cols[header.indexOf('station_nm')] || '').trim(),
      lat,
      lon,
    })
  }
  return out
}

const ivCache = new Map<string, { at: number; value: InstantaneousCfs | null }>()
const IV_TTL_MS = 5 * 60 * 1000

/**
 * Latest instantaneous discharge (cfs) from USGS NWIS IV JSON.
 * Returns null when the site has no current 00060 value (common for discontinued gages).
 */
export async function fetchInstantaneousCfs(siteNo: string): Promise<InstantaneousCfs | null> {
  const cached = ivCache.get(siteNo)
  if (cached && Date.now() - cached.at < IV_TTL_MS) return cached.value

  const loc = ogcMonitoringLocationId(siteNo)
  const url =
    `${OGC_LATEST}?f=json&monitoring_location_id=${encodeURIComponent(loc)}` +
    '&parameter_code=00060&limit=1'
  const res = await fetch(url)
  if (!res.ok) throw new Error(`USGS latest-continuous: HTTP ${res.status}`)
  const result = parseLatestContinuousOgc((await res.json()) as OgcFeatureCollection)
  ivCache.set(siteNo, { at: Date.now(), value: result })
  return result
}

