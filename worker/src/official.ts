/** Official state water-right record links. Templates stay generic; IDs come from the query. */

const SEARCH_PAGES: Record<string, (id: string) => string> = {
  CO: id => `https://dwr.state.co.us/Tools/Structures/${encodeURIComponent(id.replace(/\D/g, '').padStart(7, '0'))}`,
  UT: id => `https://www.waterrights.utah.gov/asp_apps/waterRightSearch/WaterRightSearch.asp?wrnum=${encodeURIComponent(id)}`,
  MT: id => `https://gis.dnrc.mt.gov/apps/WRQS/?search=${encodeURIComponent(id)}`,
  WY: id => `https://seoweb.wyo.gov/ePermit/Common/Search.aspx?search=${encodeURIComponent(id)}`,
  OR: id => `https://apps.wrd.state.or.us/apps/wr/wrinfo/?search=${encodeURIComponent(id)}`,
  NV: id => `https://tools.water.nv.gov/WaterRightsSearch.aspx?search=${encodeURIComponent(id)}`,
  AZ: id => `https://infoshare.azwater.gov/docushare/dsweb/View/Collection-93`,
  WA: id => `https://appswr.ecology.wa.gov/waterrighttrackingsystem/WaterRights/WaterRightSearch.aspx?search=${encodeURIComponent(id)}`,
  NM: id => `https://www.ose.nm.gov/WRAB/`,
  CA: id => `https://ciwqs.waterboards.ca.gov/ciwqs/ewrims/search.jsp?search=${encodeURIComponent(id)}`,
  TX: () => 'https://www.tceq.texas.gov/permitting/water_rights/wr-permitting/wrwud',
  OK: () => 'https://www.owrb.ok.gov/wd/search/search.php',
  KS: () => 'https://www.agriculture.ks.gov/divisions-programs/division-of-water-resources/water-appropriation/water-right-search-tool-wimas',
  NE: () => 'https://nednr.nebraska.gov/dynamic/WaterRights/WaterRights/SurfaceWaterRightsSearchIndex',
  SD: () => 'https://danr.sd.gov/OfficeOfWater/WaterRights/default.aspx',
  ID: id => {
    const match = id.trim().match(/^(\d+)\s*-\s*(\d+)([A-Za-z]?)$/)
    if (!match) return 'https://research.idwr.idaho.gov/apps/Shared/LfRelatedDocs/Home/Search'
    return `https://research.idwr.idaho.gov/apps/shared/WrExtSearch/Reports/WaterRightReport?basin=${match[1]}&seq=${match[2]}&suffix=${match[3].toUpperCase()}`
  },
}

export function officialWaterRightUrl(state: string, id: string): string | null {
  const builder = SEARCH_PAGES[state.trim().toUpperCase()]
  if (!builder) return null
  return builder(id.trim())
}

export function officialRecordFromFeature(
  template: string | null | undefined,
  properties: Record<string, unknown>,
  state: string,
  id: string,
): string | null {
  const doc = properties.doc
  if (typeof doc === 'string' && /^https?:\/\//.test(doc)) return doc
  if (template && template !== '{doc}' && /^https?:\/\//.test(template) && !template.includes('{')) return template
  return officialWaterRightUrl(state, id)
}
