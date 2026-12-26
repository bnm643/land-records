/** Reference copy for the About dialog.
 * Counts, dates, and dataset links come from the layer registry.
 * Extra links are the services named in the map code and the ETL scripts.
 */

import { MISSING_COUNTIES_NOTE } from './countyCoverage'

export interface AboutLayerRef {
  id: string
  title: string
  state?: string | null
  sourceUrl?: string
  attribution?: string
  disclaimer?: string
  fetched?: string | null
  downloaded?: string | null
  version?: string | null
  count?: number | null
  ready?: boolean
  defaultOn?: boolean
  group?: string | null
  sourceLayer?: string | null
}

export interface AboutStateRef {
  id: string
  name: string
  agency?: string
  areaLabel?: string
  ready?: boolean
}

export interface AboutNamePolicy {
  state: string
  names: string
  terms: string
}

export interface AboutDisputeSource {
  title: string
  url: string
}

export interface AboutInput {
  layers: AboutLayerRef[]
  states?: AboutStateRef[]
  groups?: Array<{ id: string; title: string }>
  namePolicy?: AboutNamePolicy[]
  disputeSources?: AboutDisputeSource[]
}

export interface AboutSection {
  title: string
  paragraphs: string[]
}

export interface AboutSource {
  publisher: string
  dataset: string
  href: string
}

export interface AboutDocument {
  intro: string[]
  sections: AboutSection[]
  sources: AboutSource[]
}

/** Project license shown in About & sources. */
export const PROJECT_LICENSE = {
  label: 'MITNC-1.0 (MIT + NO CLAUDE)',
  href: 'https://github.com/the-shop/mitnc',
  fileHref: '/LICENSE',
} as const

const STATE_NAME: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri',
  MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio',
  OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}

/** Services used by the viewer or the ETL that are not rows in the layer registry. */
const EXTRA_SOURCES: AboutSource[] = [
  {
    publisher: 'U.S. Census Bureau',
    dataset: '2025 Cartographic Boundary File, states, 1:500,000',
    href: 'https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_500k.zip',
  },
  {
    publisher: 'Esri',
    dataset: 'World Imagery',
    href: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer',
  },
  {
    publisher: 'Esri',
    dataset: 'World Imagery Wayback',
    href: 'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer',
  },
  {
    publisher: 'Esri',
    dataset: 'World Topo Map',
    href: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer',
  },
  {
    publisher: 'OpenStreetMap',
    dataset: 'OpenStreetMap',
    href: 'https://www.openstreetmap.org/copyright',
  },
  {
    publisher: 'OpenET',
    dataset: 'OpenET Ensemble',
    href: 'https://openet-api.org/raster/timeseries/polygon',
  },
  {
    publisher: 'U.S. Geological Survey',
    dataset: 'Elevation Point Query Service',
    href: 'https://epqs.nationalmap.gov/v1/json',
  },
  {
    publisher: 'U.S. Geological Survey',
    dataset: 'The National Map product access',
    href: 'https://tnmaccess.nationalmap.gov/api/v1/products',
  },
  {
    publisher: 'Idaho Department of Water Resources',
    dataset: 'New water-right transfers workbook',
    href: 'https://research.idwr.idaho.gov/apps/waterrights/querynewtransfers/Home/DownloadExcel',
  },
  {
    publisher: 'Idaho Department of Water Resources',
    dataset: 'Appropriation application points',
    href: 'https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/AppropriationApplicationPods/FeatureServer/0',
  },
  {
    publisher: 'Idaho Department of Water Resources',
    dataset: 'Appropriation permit points',
    href: 'https://gis.idwr.idaho.gov/hosting/rest/services/Allocation/AppropriationPermitPods/FeatureServer/0',
  },
  {
    publisher: 'Colorado Division of Water Resources',
    dataset: 'Well permit action history',
    href: 'https://dwr.state.co.us/Rest/GET/api/v2/wellpermits/wellpermitactionhistory/',
  },
  {
    publisher: 'Montana Department of Natural Resources and Conservation',
    dataset: 'Water right points of diversion',
    href: 'https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/1',
  },
  {
    publisher: 'Idaho Department of Water Resources',
    dataset: 'Water rights accounting history',
    href: 'https://research.idwr.idaho.gov/apps/Shared/WaterServices/Accounting/History',
  },
  {
    publisher: 'Snake River Basin Adjudication',
    dataset: 'Subcase summary report',
    href: 'https://srba.idaho.gov/SREPT.HTM',
  },
  {
    publisher: 'Idaho Department of Water Resources',
    dataset: 'Curtailment notices and orders',
    href: 'https://idwr.idaho.gov/legal-matters/curtailments/',
  },
  {
    publisher: 'Idaho Department of Water Resources',
    dataset: 'Surface Water Coalition delivery call',
    href: 'https://idwr.idaho.gov/legal-matters/swc-delivery-call/',
  },
  {
    publisher: 'Colorado Division of Water Resources',
    dataset: 'Administrative calls',
    href: 'https://dwr.state.co.us/Tools/AdministrativeCalls',
  },
  {
    publisher: 'Colorado Division of Water Resources',
    dataset: 'Active administrative calls',
    href: 'https://dwr.state.co.us/Tools/AdministrativeCalls/Active',
  },
  {
    publisher: 'Utah Division of Water Rights',
    dataset: 'Drought updates and priority distribution',
    href: 'https://waterrights.utah.gov/drought/',
  },
  {
    publisher: 'Montana Department of Natural Resources and Conservation',
    dataset: 'Water distribution and commissioner resources',
    href: 'https://dnrc.mt.gov/Water-Resources/Water-Rights/Water-Distribution-and-Commissioner-Resources',
  },
  {
    publisher: 'Oregon Water Resources Department',
    dataset: 'Distribution and regulation',
    href: 'https://www.oregon.gov/owrd/programs/regulation/pages/default.aspx',
  },
  {
    publisher: 'Nevada Division of Water Resources',
    dataset: 'Water administration',
    href: 'https://water.nv.gov/',
  },
  {
    publisher: 'Wyoming State Engineer\'s Office',
    dataset: 'Water administration',
    href: 'https://seo.wyo.gov/home',
  },
  {
    publisher: 'Arizona Department of Water Resources',
    dataset: 'Active Management Areas and Irrigation Non-Expansion Areas',
    href: 'https://www.azwater.gov/ama/active-management-area-overview',
  },
  {
    publisher: 'Arizona Department of Water Resources',
    dataset: 'Wells 55 registry search',
    href: 'https://www.azwater.gov/permitting-wells/well-record-search',
  },
  {
    publisher: 'Arizona Game and Fish Department',
    dataset: 'Hunting regulations and game management units',
    href: 'https://www.azgfd.com/hunting/',
  },
  {
    publisher: 'Arizona State Land Department',
    dataset: 'State Trust Land',
    href: 'https://land.az.gov/',
  },
  {
    publisher: 'Washington State Department of Ecology',
    dataset: 'Drought response',
    href: 'https://ecology.wa.gov/water-shorelines/water-supply/water-availability/statewide-conditions/drought-response',
  },
  {
    publisher: 'Washington State Department of Ecology',
    dataset: 'Yakima Basin water supply',
    href: 'https://ecology.wa.gov/water-shorelines/water-supply/water-availability/yakima-basin',
  },
  {
    publisher: 'Washington State Department of Ecology',
    dataset: 'Curtailing water use',
    href: 'https://ecology.wa.gov/regulations-permits/compliance-enforcement/water-use-compliance/curtailing-water-use',
  },
  {
    publisher: 'Washington State Department of Ecology',
    dataset: 'Water Right Tracking System',
    href: 'https://appswr.ecology.wa.gov/waterrighttrackingsystem/WaterRights/WaterRightSearch.aspx',
  },
  {
    publisher: 'Washington Department of Fish and Wildlife',
    dataset: 'Hunting locations',
    href: 'https://wdfw.wa.gov/hunting/locations',
  },
  {
    publisher: 'Washington Department of Natural Resources',
    dataset: 'Managed lands',
    href: 'https://www.dnr.wa.gov/managed-lands',
  },
  {
    publisher: 'New Mexico Office of the State Engineer',
    dataset: 'Active Water Resource Management',
    href: 'https://www.ose.nm.gov/AWRM/index.php',
  },
  {
    publisher: 'New Mexico Office of the State Engineer',
    dataset: 'WATERS and water rights lookup',
    href: 'https://www.ose.nm.gov/WRAB/',
  },
  {
    publisher: 'New Mexico Department of Wildlife',
    dataset: 'Game management units',
    href: 'https://wildlife.dgf.nm.gov/hunting/maps/big-game-unit-maps-pdfs/',
  },
  {
    publisher: 'New Mexico State Land Office',
    dataset: 'State trust land',
    href: 'https://www.nmstatelands.org/',
  },
  {
    publisher: 'California State Water Resources Control Board',
    dataset: 'CalWATRS water-right records',
    href: 'https://www.waterboards.ca.gov/upward/calwatrs/',
  },
  {
    publisher: 'California State Water Resources Control Board',
    dataset: 'CalWATRS geospatial relationships',
    href: 'https://publish.data.ca.gov/dataset/calwatrs-geospatial',
  },
  {
    publisher: 'California Department of Water Resources',
    dataset: 'Well completion reports',
    href: 'https://water.ca.gov/Programs/Groundwater-Management/Wells/Well-Completion-Reports',
  },
  {
    publisher: 'California Department of Water Resources',
    dataset: 'Critically overdrafted basins',
    href: 'https://water.ca.gov/Programs/Groundwater-Management/Bulletin-118/Critically-Overdrafted-Basins',
  },
  {
    publisher: 'California State Water Resources Control Board',
    dataset: 'Scott River watershed curtailment orders',
    href: 'https://www.waterboards.ca.gov/drought/scott_shasta_rivers/curtailment_addenda/',
  },
  {
    publisher: 'California State Water Resources Control Board',
    dataset: 'Shasta River watershed curtailment orders',
    href: 'https://www.waterboards.ca.gov/drought/scott_shasta_rivers/shasta_curtailment.html',
  },
  {
    publisher: 'California Department of Fish and Wildlife',
    dataset: 'Deer hunting',
    href: 'https://wildlife.ca.gov/Hunting/Deer',
  },
]

function byId(layers: AboutLayerRef[], id: string): AboutLayerRef | undefined {
  return layers.find(layer => layer.id === id && layer.ready !== false)
}

function readyLayers(layers: AboutLayerRef[]): AboutLayerRef[] {
  return layers.filter(layer => layer.ready !== false)
}

function stateName(id: string, states: AboutStateRef[]): string {
  return states.find(state => state.id === id)?.name || STATE_NAME[id] || id
}

function joinNames(names: string[]): string {
  const unique = [...new Set(names.filter(Boolean))]
  if (unique.length === 0) return ''
  if (unique.length === 1) return unique[0]
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`
  return `${unique.slice(0, -1).join(', ')}, and ${unique[unique.length - 1]}`
}

function layerStateIds(layer: AboutLayerRef): string[] {
  const raw = (layer.state || '').trim()
  if (!raw || raw === 'US') return []
  return raw.split(',').map(part => part.trim()).filter(Boolean)
}

function namesForIds(ids: string[], states: AboutStateRef[]): string[] {
  return ids.map(id => stateName(id, states))
}

function publishedStateNames(layers: AboutLayerRef[], states: AboutStateRef[]): string[] {
  const ready = states.filter(state => state.ready !== false)
  if (ready.length) return ready.map(state => state.name)
  const ids = new Set<string>()
  for (const layer of readyLayers(layers)) {
    for (const id of layerStateIds(layer)) ids.add(id)
  }
  return [...ids].map(id => stateName(id, states))
}

function familyCoverage(
  layers: AboutLayerRef[],
  states: AboutStateRef[],
  match: (layer: AboutLayerRef) => boolean,
  noun: string,
): string {
  const parts: string[] = []
  for (const layer of readyLayers(layers)) {
    if (!match(layer)) continue
    const ids = layerStateIds(layer)
    const label = ids.length === 1 ? stateName(ids[0], states) : (ids.length ? joinNames(namesForIds(ids, states)) : layer.title)
    const count = layer.count == null ? '' : `, ${layer.count.toLocaleString('en-US')} ${noun}`
    const fetched = layer.fetched ? `, fetched ${layer.fetched}` : ''
    const downloaded = layer.downloaded && layer.downloaded !== layer.fetched
      ? `, downloaded ${layer.downloaded}`
      : ''
    parts.push(`${label}${count}${fetched}${downloaded}`)
  }
  return parts.length ? `${parts.join('. ')}.` : ''
}

function familyStates(layers: AboutLayerRef[], states: AboutStateRef[], match: (layer: AboutLayerRef) => boolean): string {
  const ids: string[] = []
  for (const layer of readyLayers(layers)) {
    if (!match(layer)) continue
    ids.push(...layerStateIds(layer))
  }
  return joinNames(namesForIds(ids, states))
}

function pendingFamily(layers: AboutLayerRef[], states: AboutStateRef[], match: (layer: AboutLayerRef) => boolean): string {
  const labels: string[] = []
  for (const layer of layers) {
    if (layer.ready !== false || !match(layer)) continue
    const ids = layerStateIds(layer)
    const state = ids.length === 1 ? stateName(ids[0], states) : layer.title
    labels.push(`${state} ${layer.title.toLowerCase()}`)
  }
  return labels.length ? `Registered and waiting on a published archive: ${joinNames(labels)}.` : ''
}

function layerInventory(layers: AboutLayerRef[], states: AboutStateRef[], groups: Array<{ id: string; title: string }>): string[] {
  const titles = new Map(groups.map(group => [group.id, group.title]))
  const byGroup = new Map<string, AboutLayerRef[]>()
  for (const layer of readyLayers(layers)) {
    const group = layer.group || 'water'
    const rows = byGroup.get(group) || []
    rows.push(layer)
    byGroup.set(group, rows)
  }
  const paragraphs: string[] = []
  for (const [group, rows] of byGroup) {
    const heading = titles.get(group) || group
    const items = rows.map(layer => {
      const ids = layerStateIds(layer)
      const where = ids.length ? joinNames(namesForIds(ids, states)) : 'the current view'
      const start = layer.defaultOn ? 'starts on' : 'starts off'
      return `${layer.title} (${where}, ${start})`
    })
    paragraphs.push(`${heading}: ${items.join('; ')}.`)
  }
  return paragraphs
}

function cleanUrl(raw: string | null | undefined): string {
  const href = (raw || '').trim()
  if (!/^https:\/\//.test(href) || href.includes('{')) return ''
  return href
}

function datasetLabel(layer: AboutLayerRef): string {
  const version = layer.version?.replace(/\.$/, '').trim() || ''
  const state = layer.state && !layer.state.includes(',') && layer.state !== 'US'
    ? STATE_NAME[layer.state] || layer.state
    : ''
  const titled = state ? `${layer.title} (${state})` : layer.title
  if (!version) return titled
  if (version.toLowerCase().includes(layer.title.toLowerCase())) return version
  return `${titled}. ${version}`
}

function section(title: string, paragraphs: Array<string | undefined>): AboutSection {
  return { title, paragraphs: paragraphs.filter((item): item is string => Boolean(item && item.trim())) }
}

function versionSentence(layers: AboutLayerRef[], ids: string[]): string {
  const versions = [...new Set(ids.map(id => byId(layers, id)?.version?.replace(/\.$/, '').trim()).filter((item): item is string => Boolean(item)))]
  return versions.length ? `Dataset: ${versions.join('; ')}.` : ''
}

function asAboutInput(input: AboutLayerRef[] | AboutInput): AboutInput {
  return Array.isArray(input) ? { layers: input } : input
}

export function aboutDocument(input: AboutLayerRef[] | AboutInput): AboutDocument {
  const registry = asAboutInput(input)
  const layers = registry.layers
  const states = registry.states || []
  const groups = registry.groups || []
  const published = joinNames(publishedStateNames(layers, states))
  const disputeLayer = layers.find(layer => layer.id === 'water-disputes')
  const curtailmentLayer = layers.find(layer => layer.id === 'water-curtailment')
  const disputeStates = disputeLayer ? joinNames(namesForIds(layerStateIds(disputeLayer), states)) : ''
  const curtailmentStates = curtailmentLayer ? joinNames(namesForIds(layerStateIds(curtailmentLayer), states)) : ''
  const intro = [
    'Open Land Records is a free viewer of public land, parcel, and water records for the United States.',
    published ? `The published states are ${published}.` : '',
    'A record opens the agency page when that page is in the data. Confirm a right, a boundary, or a filing with the agency that published it.',
    'The area menu limits the map to one basin or district. The codes are the numbers the state publishes. The number is the state\'s basin or water-district code. New Mexico basin codes are the letters the Office of the State Engineer publishes.',
  ].filter(Boolean)

  const sections: AboutSection[] = [
    section('Published layers', [
      'This list is the live layer registry. A later registry change updates this section.',
      ...layerInventory(layers, states, groups),
    ]),
    section('Map styles', [
      'Satellite is the default style. It uses Esri World Imagery. Labels start on. A first load turns no data layers on, and every sidebar group starts collapsed.',
      'The Imagery year slider in the Map control on the map selects one Esri World Imagery Wayback release per year. The releases in this control run from 2014 to the current imagery.',
      'Streets uses OpenStreetMap. Topo map uses Esri World Topo Map.',
      'Land managers is a translucent overlay in Imagery overlays. It draws the Bureau of Land Management Surface Management Agency map on top of Satellite, Streets, or Topo map, with its legend and an opacity slider. Other layers draw on top of Satellite, Streets, or Topo map.',
      'Each published state is outlined with the U.S. Census Bureau 2025 cartographic boundary. That line is the state edge on Satellite, Streets, and Topo map.',
    ]),
    section('Points of diversion', [
      'A point of diversion is where water is taken. The symbol is the location the state published for that water right.',
      'The priority-year filter and the groundwater or surface-water filter apply to these points. The layer starts off. Turn it on, or pick Water & Curtailment.',
      familyCoverage(layers, states, layer => layer.id.endsWith('-pods'), 'points'),
      pendingFamily(layers, states, layer => layer.id.endsWith('-pods')),
      'Idaho points come from the IDWR WaterRightPods service. Appropriation applications and permits are separate IDWR services. Those services feed the filings list and are omitted from this layer.',
      'Colorado points are HydroBase net amounts. The diversion rate is the net absolute amount in cubic feet per second, or the net conditional amount when no absolute rate is decreed. Annual volume uses the same rule, in acre-feet.',
      'Oregon points come from the Water Resources Department water-rights service, including municipal rights. Nevada points come from the Division of Water Resources points-of-diversion service.',
      'Wyoming has no statewide surface point-of-diversion service on this map. Spring permits are a separate layer and stay off until turned on.',
      'Nebraska points of diversion are Department of Natural Resources surface-water right diversions. South Dakota points are Department of Agriculture and Natural Resources water-right permits. Kansas points of diversion are the WIMAS service from the Division of Water Resources.',
      'Arizona points come from the Department of Water Resources surface-water filing points and from statement-of-claimant diversion points. Programs 33, 36, and 38 are on the filing service. Statements of claimant are the 39-series claims.',
      'Washington points come from the Department of Ecology WaterDiversionsNHD surface diversion layer. Groundwater device points on the public map service publish a location id without the water-right document.',
      'New Mexico points come from the Office of the State Engineer WATERS points-of-diversion service. That layer includes wells, surface declarations, and surface permits.',
      'California points come from the State Water Board eWRIMS points-of-diversion service. Priority dates, claim types, and face values come from the weekly CalWATRS geospatial file. Appropriative, riparian, and pre-1914 claim types are stored as published.',
    ]),
    section('Places of use', [
      'A place of use is where water may be used. The polygon is the land the water right is allowed to cover.',
      'Click a polygon to open the water right. The popup shows the priority date and priority year first. When a place-of-use polygon omits that date, the map joins it from the linked point of diversion, the search index, or the agency record. When the link index has a point of diversion, the map draws a line to that point. The priority-year filter applies to these polygons. The layer starts off. Turn it on, or pick Water & Curtailment.',
      familyCoverage(layers, states, layer => layer.id.endsWith('-pou') || layer.sourceLayer === 'pou', 'places'),
      pendingFamily(layers, states, layer => layer.id.endsWith('-pou') || layer.sourceLayer === 'pou'),
      'Colorado places of use are the Division of Water Resources irrigated-lands inventory. In the 2026-12-06 extract, 66,513 parcels list a structure id and link to a diversion. Twelve parcels have no structure id and stay on the map without that link.',
      'Utah places of use are the Division of Water Rights irrigation place-of-use service. Non-irrigation places of use are absent from that public service.',
      'Wyoming has no statewide place-of-use service on this map.',
      'Arizona publishes surface-water places of use as cadastral points. Statewide place-of-use polygons are absent from the public Department services, so this map does not draw Arizona place-of-use polygons.',
      'Washington places of use are the Department of Ecology active joined place-of-use layer.',
      'New Mexico has no statewide place-of-use polygon service on the public Office of the State Engineer endpoints. District 1 publishes a local place-of-use service, and that local service stays off this map.',
      'California places of use stay off this map. CalWATRS lists place-of-use records without polygon shapes, and the public Water Board GIS folder publishes points of diversion.',
    ]),
    section('Wells', [
      'Wells are a separate layer from water-right points. The layer starts off. Turn it on, or pick Water & Curtailment.',
      familyCoverage(layers, states, layer => layer.id.endsWith('-wells') || layer.sourceLayer === 'wells', 'wells'),
      pendingFamily(layers, states, layer => layer.id.endsWith('-wells') || layer.sourceLayer === 'wells'),
      'Idaho wells include the static water level recorded at construction. Priority stays on the water right.',
      'Colorado wells are well permits. Contact names are omitted.',
      'Utah wells are well logs. Montana wells are Montana Bureau of Mines and Geology GWIC sites. The GWIC layer used here has no owner, depth, or static water level.',
      'Oregon wells are well reports. Nevada wells are well driller reports. Wyoming wells are groundwater permits from the State Engineer\'s Office.',
      'Arizona wells are the Wells 55 registry. Mailing addresses and driller license numbers are omitted.',
      'Washington wells are Department of Ecology well reports. Street addresses, parcel numbers, and driller license numbers are omitted.',
      'New Mexico wells are groundwater points of diversion with a published well depth from the same WATERS extract.',
      'California wells are Department of Water Resources well completion reports. Most points sit at the center of the PLSS section. Street locations, cities, APNs, and driller names are omitted.',
      'Texas wells are the Texas Water Development Board groundwater database. Nebraska wells are Department of Natural Resources registered wells. Oklahoma wells are Oklahoma Water Resources Board records. Kansas wells are Kansas Geological Survey WWC5 logs. South Dakota wells are Department of Agriculture and Natural Resources well logs. Kansas points of diversion are the WIMAS service from the Division of Water Resources.',
      'Florida springs come from the Department of Environmental Protection. Louisiana, Arkansas, Kentucky, Alabama, and Mississippi oil and gas wells load from the state oil and gas services for the current view.',
    ]),
    section('Administrative areas', [
      'Administrative areas are the boundaries the state uses to administer water. The layer starts off.',
      familyCoverage(layers, states, layer => /-(basins|districts|areas)$/.test(layer.id), 'areas'),
      pendingFamily(layers, states, layer => /-(basins|districts|areas)$/.test(layer.id)),
      'Idaho and Montana use basins. Colorado uses water districts. Utah uses water-right areas. Oregon uses administrative basins. Nevada uses hydrographic basins. New Mexico uses declared underground water basins. California uses Department of Water Resources hydrologic regions. Wyoming has no official water-division polygon on this map.',
      'Arizona uses groundwater basins in the area menu. Active Management Areas and Irrigation Non-Expansion Areas are a separate outline layer.',
      'Washington uses Water Resource Inventory Areas.',
      'Texas uses river basins and groundwater conservation districts. Oklahoma uses Comprehensive Water Plan planning basins. Kansas uses groundwater management districts. Nebraska uses Natural Resources Districts. Oklahoma aquifers are the Water Resources Board aquifer outlines. Texas Edwards Aquifer zones, North Dakota surficial aquifers, and the Nebraska Ogallala Group are separate outlines.',
      'Florida uses water management districts from the Department of Environmental Protection.',
    ]),
    section('Disputes', [
      disputeStates
        ? `Dispute marks cover ${disputeStates}.`
        : 'Dispute marks appear where the dispute layer is published.',
      disputeLayer?.disclaimer || '',
      disputeLayer?.defaultOn ? 'The layer starts on.' : 'The layer starts off.',
      'The mark appears from zoom 6. Turn Disputes on, or pick Due Diligence.',
      'Idaho marks come from the Snake River, Coeur d\'Alene-Spokane, Palouse, Clark Fork-Pend Oreille, and Bear River basin adjudication dockets, objection registers, and open contested subcase reports. An active IDWR contested case is included when the official page names a water right that matches an IDWR point of diversion. A protest window is the published deadline to file an objection, and it stays on the Idaho notice.',
      ...(registry.disputeSources || []).map(source => source.title),
    ]),
    section('Curtailment and calls', [
      'Curtailment and call marks show curtailment orders, priority calls, mitigation zones, and critical groundwater areas published by the state water agencies. The layer starts off so the polygons do not cover the rest of the map. Turn Curtailment & Calls on, or pick Water & Curtailment. The map follows the viewport and loads every state in view. The basin or water-area menu sits under Water when the focused state publishes administrative areas.',
      curtailmentStates ? `Published coverage is ${curtailmentStates}.` : '',
      curtailmentLayer?.disclaimer || '',
      curtailmentLayer?.attribution ? `Sources: ${curtailmentLayer.attribution}.` : '',
      'A mark opens the agency, status, priority-date cutoff, effective date, calling right, affected summary, mitigation note, and the official order. A water right named on a curtailment record, or a right whose priority date is junior to an active curtailment covering its state, basin, or mapped place, shows a Curtailment / Call mark on the record.',
    ]),
    section('Transfers and filings', [
      'Transfer applications are listed for Idaho. The source is the IDWR new-transfers workbook: received date, applicant, amounts, protest deadline, and document link. Applicant names from that workbook are shown.',
      'What\'s here lists Idaho transfer applications within 5 miles. The place is the current right\'s existing point of diversion or place of use.',
      'The filings list also uses Idaho appropriation-application points, Idaho appropriation-permit points, Idaho well construction dates, Colorado well-permit action history, and Montana application issue dates.',
      'Idaho permits in the feed use the priority date. That permit service has no separate issue date. Idaho ownership changes have no dated field on the water-right point service.',
      'Colorado decreed-right transfers are absent from the feed. The free net-amount and transaction endpoints do not publish water-court change cases.',
      'Montana transfers are absent from the feed. The diversion service has no transfer date, and GWIC wells have no construction date.',
      'Utah filings are absent from the feed. Points of diversion store priority as text, and well logs have no construction date.',
    ]),
    section('Tax lots and assessor', [
      'Tax Lots / Assessor starts off. Turn it on to draw open public tax lots from zoom 13 and to read parcel id, acres, assessed values, tax class, and public owner or situs where the state publishes them. What\'s here asks for the tax lot at the point even when the layer is off. Mailing addresses, phones, and emails stay out.',
      'Montana, Utah, Washington, Wyoming, Wisconsin, North Carolina, Nevada, Massachusetts, Connecticut, Vermont, West Virginia, Florida, and Arkansas publish statewide cadastral attributes. Idaho, Colorado, Oregon, Minnesota, New York, Maine, and Tennessee publish county-gated or participating-county lots. Arizona, California, Indiana, Ohio, Virginia, Pennsylvania, Delaware, and New Hampshire publish parcel geometry and a parcel number. Nebraska, New Jersey, and Maryland publish parcel id, acres, situs, and assessed values. North Dakota publishes parcel id, acres, and county. New Mexico, Texas, Kansas, South Dakota, Oklahoma, Michigan, Rhode Island, and the remaining states keep the federal layers while a free statewide assessor feed is coming soon.',
    ]),
    section('Parcels', [
      familyStates(layers, states, layer => layer.sourceLayer === 'parcels' || layer.id.endsWith('-parcels'))
        ? `Parcels are published for ${familyStates(layers, states, layer => layer.sourceLayer === 'parcels' || layer.id.endsWith('-parcels'))}.`
        : '',
      familyCoverage(layers, states, layer => layer.sourceLayer === 'parcels' || layer.id.endsWith('-parcels'), 'parcels'),
      pendingFamily(layers, states, layer => layer.sourceLayer === 'parcels' || layer.id.endsWith('-parcels')),
      'Idaho parcels come from county assessor open services and the Idaho Office of Information Technology Services. Owner names are shown when the county publishes them. Mailing addresses, phones, and emails are omitted.',
      'Utah parcels are the Utah Geospatial Resource Center statewide parcel service. The parcel popup shows parcel id, acres when the county record has them, county, and the county record link. An owner is shown when a source field is present. The statewide service and the Land Information Record services have no owner-name column.',
      'Montana parcels are the Montana Cadastral layer. Parcel owner names are shown. Phone numbers, emails, and mailing addresses are omitted.',
      'Texas parcels are the TxGIO StratMap Land Parcels statewide release. Owner names are shown when the appraisal district publishes them. Mailing addresses, situs lines, phones, emails, and assessed values are omitted. Donley County is absent from the 2026 release.',
      'Arizona parcels are the AZGeo statewide cache. The public layer publishes a parcel number, a place name, and a situs address. Owner names are absent from that cache.',
      'Washington parcels are the WaTech Current Parcels service. All 39 counties are on the 2026 layer. The public layer publishes parcel id, county, and the county record link. Owner names stay on the GeoPortal ownership service. Situs addresses and values are omitted. The layer stays off until the parcel tile archive is built.',
      'New Mexico has no clean public statewide parcel REST service. RGIS has no statewide property lines. The Office of the State Engineer parcel folder requires a token. The University of New Mexico parcel layer is a campus extract. County rolls stay with the county offices.',
      'California parcels are the Department of Water Resources assessor layer. The public layer publishes parcel number, county, and situs. Owner names are absent from that layer.',
      'Nevada parcels are the Department of Transportation statewide compilation dated 2018-12-31. The public layer publishes parcel number, owner, acres, county, and situs.',
      'Wisconsin, Minnesota, Indiana, Ohio, North Carolina, Virginia, New York, Pennsylvania, Nebraska, North Dakota, Nevada, Arizona, California, New Jersey, Maryland, Delaware, West Virginia, Vermont, New Hampshire, Maine, Massachusetts, Connecticut, Florida, Arkansas, and Tennessee parcels load from the public statewide service for the current view.',
      MISSING_COUNTIES_NOTE,
    ]),
    section('Public land', [
      'Public land is the fee-manager layer of PAD-US, the U.S. Geological Survey Protected Areas Database. The layer starts off.',
      familyCoverage(layers, states, layer => layer.sourceLayer === 'publicland' || layer.id.endsWith('-public-land'), 'polygons'),
      pendingFamily(layers, states, layer => layer.sourceLayer === 'publicland' || layer.id.endsWith('-public-land')),
      versionSentence(layers, readyLayers(layers).filter(layer => layer.sourceLayer === 'publicland' || layer.id.endsWith('-public-land')).map(layer => layer.id)),
      'Idaho, Colorado, Utah, Montana, Wyoming, Oregon, and Nevada use published PAD-US tile archives. Other catalog states request the PAD-US fee-manager service for the current view.',
    ]),
    section('Grazing allotments', [
      'Grazing allotments are Bureau of Land Management allotment polygons. The layer starts off.',
      familyCoverage(layers, states, layer => layer.sourceLayer === 'grazing' || layer.id.endsWith('-grazing'), 'allotments'),
      pendingFamily(layers, states, layer => layer.sourceLayer === 'grazing' || layer.id.endsWith('-grazing')),
      versionSentence(layers, readyLayers(layers).filter(layer => layer.sourceLayer === 'grazing' || layer.id.endsWith('-grazing')).map(layer => layer.id)),
    ]),
    ...(byId(layers, 'trust-leases') ? [section('State trust leases', [
      'State trust leases are school-trust grazing and agricultural lease tracts posted by the Montana Department of Natural Resources and Conservation, the Nebraska Board of Educational Lands and Funds, and the Utah School and Institutional Trust Lands Administration. The layer starts off.',
      'Each tract keeps its lease or agreement number, county, acres, and status, plus the bid deadline, auction date, rental, or improvement buyout when the state posts them. Lessee and permittee names are not collected or shown.',
      'An outline can be a whole section, the state trust parcels in a section, or the state permit polygon, so it can be larger than the leased part. Each record links to the state posting, and the table is available as a CSV download. The data refreshes weekly.',
      versionSentence(layers, ['trust-leases']),
    ])] : []),
    section('Conservation easements', [
      'Conservation easements are the National Conservation Easement Database complete dataset. The layer starts off.',
      familyCoverage(layers, states, layer => layer.sourceLayer === 'easements' || layer.id.endsWith('-easements'), 'easements'),
      pendingFamily(layers, states, layer => layer.sourceLayer === 'easements' || layer.id.endsWith('-easements')),
      versionSentence(layers, readyLayers(layers).filter(layer => layer.sourceLayer === 'easements' || layer.id.endsWith('-easements')).map(layer => layer.id)),
      'Withheld records and records marked no-download are excluded.',
    ]),
    section('Land managers', [
      'Land managers shows who manages the surface: Bureau of Land Management, U.S. Forest Service, state, or private. Turn it on in the Map control on the map, under Imagery overlays, with Satellite, Streets, or Topo map as the style.',
      'The fill is the Bureau of Land Management Surface Management Agency cached map, including private land. The legend lists those four classes. A click on the overlay reads the manager at that point. What\'s here also asks for the manager while the overlay is off.',
      published ? `Coverage is ${published}.` : '',
      'The service maps the surface manager. The mineral estate is omitted. The overlay starts off at 40 percent opacity, and Satellite remains the default.',
    ]),
    section('Hunting units', [
      'Hunting units are outlines for the current view, from about zoom 5. The unit number appears as you zoom in. The layer starts off.',
      familyCoverage(layers, states, layer => layer.sourceLayer === 'hunt', 'units'),
      pendingFamily(layers, states, layer => layer.sourceLayer === 'hunt'),
      ...readyLayers(layers).filter(layer => layer.sourceLayer === 'hunt').map(layer => {
        const ids = layerStateIds(layer)
        const state = ids.length === 1 ? stateName(ids[0], states) : layer.title
        const agency = layer.attribution?.trim()
        return agency ? `${state} uses ${layer.title} from ${agency}.` : `${state} uses ${layer.title}.`
      }),
      'The line is the boundary in the agency service. The hunting regulations carry the legal description of the unit.',
    ]),
    section('Public access', [
      'Public access areas are colored for the current view, from about zoom 7. The layer starts off.',
      'Idaho is Access Yes!, the Idaho Fish and Game private-land hunting access program, and fishing and boating access sites. Colorado is state trust land, the Colorado Parks and Wildlife features with property type STL, and the Walk-in Access program. Montana is Block Management and fishing access sites.',
      'Wyoming walk-in hunting, hunter management areas, public access areas, and walk-in fishing areas come from the Game and Fish Department.',
      'Oregon Access and Habitat areas and wildlife areas come from the Department of Fish and Wildlife ArcGIS Online service. The department NRIMP server omits the browser access header.',
      'Nevada wildlife management areas come from the Department of Wildlife. A statewide private-land walk-in service is absent.',
      'Utah wildlife management areas come from the Division of Wildlife Resources.',
      'Arizona wildlife areas come from the Game and Fish Department. Arizona State Trust Land comes from the State Land Department. A recreational permit is required for many Trust Land uses.',
      'Colorado state wildlife areas come from the Colorado Parks and Wildlife managed-properties service, property type SWA.',
      'Washington private-lands hunting access includes Feel Free to Hunt, Register to Hunt, Hunt by Reservation, and Hunt by Written Permission. WDFW managed lands and DNR managed lands are separate layers.',
      'New Mexico state trust land polygons and hunting access points come from the State Land Office. Open access points only.',
      'California wildlife areas, ecological reserves, and public access lands come from the Department of Fish and Wildlife public access lands service.',
      'Kansas Walk-In Hunting Access, North Dakota PLOTS and wildlife management areas, South Dakota game production areas, Nebraska Open Fields and Waters, Texas Parks and Wildlife public hunting lands, and Oklahoma wildlife management areas come from the published agency services. Texas Permanent School Fund lands, North Dakota state trust lands, South Dakota school and public lands, and Nebraska educational trust lands are separate layers. Contact names stay off the inspect panel.',
      'Florida wildlife management areas come from the Fish and Wildlife Conservation Commission. Florida conservation lands come from the Florida Natural Areas Inventory.',
      'Georgia wildlife management areas come from the Wildlife Resources Division public lands service.',
      'North Carolina game lands come from the Wildlife Resources Commission.',
      'South Carolina open public lands come from the Department of Natural Resources public lands viewer.',
      'Virginia wildlife management areas come from the Department of Wildlife Resources.',
      'Tennessee hunting lands come from the Wildlife Resources Agency hunting-allowed service.',
      'Arkansas wildlife management areas come from the Game and Fish Commission.',
      'Alabama wildlife management areas come from the Department of Conservation and Natural Resources.',
      'Public access easements are Bureau of Land Management MAPLand lines whose interest is a public access easement. The lines cover Idaho, Colorado, Utah, Montana, Wyoming, Oregon, Nevada, Arizona, Washington, New Mexico, and California.',
      'Enrollment changes. The area links to the agency rules for entry.',
    ]),
    section('Sage-grouse habitat', [
      'Sage-grouse habitat is greater sage-grouse habitat on Bureau of Land Management and Forest Service land, from the February 2026 habitat management areas. The layer starts off.',
      familyCoverage(layers, states, layer => layer.sourceLayer === 'sagegrouse' || layer.id.endsWith('-sage-grouse'), 'polygons'),
      versionSentence(layers, readyLayers(layers).filter(layer => layer.sourceLayer === 'sagegrouse' || layer.id.endsWith('-sage-grouse')).map(layer => layer.id)),
      'The classes drawn are priority habitat, general habitat, and important habitat. Important habitat connects priority areas in Idaho. Other classes in that service are omitted: LCHMA, CHMA, LMHMA, SCHMA, OHMA, SHMA, and Anthro Mountain.',
    ]),
    section('Wildlife and field access', [
      'Wildfire burn scars, Forest Service motor vehicle use roads and trails, Bureau of Land Management routes, National Wetlands Inventory wetlands, U.S. Fish and Wildlife Service critical habitat, and published big-game migration corridors sit in Hunting and Wildlife. Each layer starts off. The Hunting and Wildlife view turns them on with the hunt units and public access areas.',
      'Wildfire burn scars are National Interagency Fire Center historic and current perimeters for the current view, from about zoom 5. Perimeters are colored by burn age: this year or last year, 1 to 3 years, 4 to 7 years, and more than 7 years. Active perimeters and incidents use a separate mark. Incident commander names stay off the inspect panel. The inspect panel names the fire, year, and acres.',
      'Forest Service motor vehicle use roads and trails appear from zoom 8. Bureau of Land Management routes appear from zoom 7. A click names the route designation.',
      'National Wetlands Inventory wetlands appear from zoom 10. A click names the wetland type.',
      'Critical habitat is the U.S. Fish and Wildlife Service final designation, requested for the current view from about zoom 6. The inspect panel names the species, listing status, and habitat unit.',
      'Idaho migration corridors are the Idaho Fish and Game mule deer migration and stopover analysis. Colorado migration corridors are the Colorado Parks and Wildlife elk, mule deer, and pronghorn corridor polygons. Wyoming migration corridors are the Game and Fish antelope, elk, and mule deer routes. Those layers start at about zoom 6. Montana publishes winter range and general distribution, and a public migration-corridor service was not on the agency endpoints used here.',
    ]),
    section('Winter range', [
      'Winter range is where the mapped species gathers in a typical winter, from the wildlife agency polygon. The layer starts off.',
      'Colorado, Montana, and Utah each have mule deer, elk, pronghorn, and moose. Utah keeps the seasons winter and winter/spring. Montana publishes the pronghorn layer as antelope winter range. Colorado pronghorn on this map is winter range. Severe winter range and winter concentration are separate Colorado layers and are omitted.',
      familyCoverage(layers, states, layer => layer.sourceLayer === 'winter' || layer.id.includes('-winter-'), 'polygons'),
      'Idaho winter range is absent. The Idaho Fish and Game seasonal-range download is limited to signed-in agency users. The public mule deer, elk, and pronghorn feature services from that agency are migration corridors and stopovers. A public moose winter-range service was not found.',
    ]),
    section('Streams, waterbodies, and canals', [
      'Streams, waterbodies, and canals and ditches come from the U.S. Geological Survey NHDPlus High Resolution service. The map requests the current view when the layer is on. Loaded features stay put while you move. The layers start off.',
      'Streams and waterbodies draw from about zoom 9. Canal and ditch lines draw from zoom 11. Dashed lines are canals and ditches. Dotted lines are pipelines. Names appear as you zoom in.',
    ]),
    section('Stream gauges', [
      'Stream gauges are active U.S. Geological Survey streamflow sites in the current view, from about zoom 7. The layer starts off. Turn it on, or pick Water & Curtailment. The site page opens from the gauge record.',
    ]),
    section('Infrastructure and utilities', [
      'Infrastructure and utilities cover electric transmission lines, electric substations, natural gas pipelines, rail lines, cell towers, airports, fire stations, and hospitals. Each layer starts off. The map requests the current view from the publishing agency.',
      'A click shows the published voltage, owner or operator, status, or facility name, with a link to the official source. Street addresses stay off the inspect panel.',
      'Transmission lines draw from about zoom 6. Pipelines and rail lines draw from about zoom 7. Substations draw from about zoom 8. Hospitals draw from about zoom 9. Cell towers and fire stations draw from about zoom 10.',
    ]),
    section('Natural resources', [
      'Natural resources holds oil and gas wells, federal mining claims, and national forest timber harvest. Each layer starts off. The map requests the current view from the publishing agency.',
      'Oil and gas wells come from each state agency that publishes them. Unpatented mining claims are Bureau of Land Management claims that are not closed, for the western states. Each shape follows the legal land description of the claim and does not trace surveyed claim lines. Several claims can share one grid square; a click lists every claim on that square. Claimant names and addresses stay out. Timber harvest is the Forest Service record of harvest units on national forests. Forests report these themselves, so some harvests are missing.',
      'Unpatented mining claims and timber harvest draw from about zoom 9. A click shows the published record and a link to the agency source.',
    ]),
    section('Zoning', [
      'Zoning draws published districts for the current view from about zoom 11. The layer starts off. Wired feeds are Oregon statewide zoning, City of Twin Falls zoning, and City of Bozeman zoning.',
      'What\'s here reports the district at the clicked point when a feed covers that spot. Other locations show County zoning feed not yet published here, with a GIS portal link when one is known.',
    ]),
    section('Field overlays', [
      'Field overlays cover SNOTEL snowpack, the U.S. Drought Monitor, and Forest Service range allotments, pastures, and improvements. Each layer starts off.',
      'SNOTEL stations show daily snow water equivalent and snow depth from the Natural Resources Conservation Service. Drought shading uses the current U.S. Drought Monitor classes D0 through D4.',
      'Range popups show the allotment, pasture, feature type, condition, and last inspection date. Permittee identifiers are omitted.',
    ]),
    section('Flood zones', [
      'Flood zones are the Federal Emergency Management Agency National Flood Hazard Layer. The map requests tiles for the current view when the layer is on, and the zone at a clicked point. The layer starts off.',
    ]),
    section('Dams', [
      'Dams are the U.S. Army Corps of Engineers National Inventory of Dams, requested for the current view from about zoom 7. The layer starts off. A click names the dam, NID identifier, hazard potential, height, and type. The official inventory is linked from the record.',
    ]),
    section('EPA environmental sites', [
      'EPA Superfund (NPL), EPA Brownfields, and EPA ECHO facilities sit in Hazards. Each layer starts off. The map requests the current view through this site, from the EPA Facility Registry Service and ECHO. Superfund and Brownfields draw from about zoom 7. ECHO facilities draw from about zoom 8. A click names the published site or facility and the registry identifier. ECHO colors mark current significant violations in red, recent noncompliance in orange, and no current violation in green. The opened record keeps that same color and explains the EPA compliance status, quarters in noncompliance, and any flagged Clean Air Act, Clean Water Act, RCRA, or drinking-water program. The official EPA Detailed Facility Report is linked from the site.',
    ]),
    section('Federal incentive tracts', [
      'Opportunity Zones, IRA energy communities, and HUBZones sit in Ownership. Each layer starts off. The map requests the current view from HUD, the Department of Energy, and the Small Business Administration. A click names the tract or county and the program. These polygons are published designations. Confirm tax treatment or firm eligibility with the publishing agency.',
    ]),
    section('Soils', [
      'Soils are the Natural Resources Conservation Service SSURGO map-unit polygons, drawn from the Soil Data Access service for the current view. A click can request the map-unit name, capability class, and NCCPI. The layer starts off.',
    ]),
    section('Township and section', [
      'Township and section lines are the Bureau of Land Management CadNSDI Public Land Survey System. Township lines draw from about zoom 9. Section lines and numbers draw from about zoom 12. The layer starts off.',
    ]),
    section('Weather', [
      'Live NEXRAD radar, GOES satellite clouds, NWS weather alerts, and live wind start off. The Weather button on the map turns radar and clouds on and starts a playback loop. Clouds start on with Weather. Alerts and wind are optional toggles on the radar bar. Nothing is requested from a weather service until radar, clouds, alerts, or wind is switched on.',
      'Clouds are GOES-West and GOES-East infrared imagery from the Iowa Environmental Mesonet, covering the Pacific, the West Coast, and CONUS. They draw under radar at partial opacity. Playback follows the radar timeline when a timestamped frame is available, and otherwise stays on the live image. In 3D the clouds sit on a plane above the terrain, just under the radar plane.',
      'Radar is NOAA National Weather Service NEXRAD base reflectivity, served by the NOAA NCEP radar service, with cached tiles from the Iowa Environmental Mesonet as a fallback, and refreshed about every 5 minutes. The playback bar can step through the last 3 hours at 5-minute frames, or the last 24 hours and 7 days at hourly frames, using Iowa Environmental Mesonet timestamped composites. Colors are dBZ, the strength of the returned signal. Radar shows precipitation in the air, and what reaches the ground can differ.',
      'Alerts are the National Weather Service watches, warnings, and advisories that have a drawn area, requested for the current view from the NOAA weather service map. A click shows the event, severity, urgency, headline, effective and expiry times, and area, with a link to the NWS record. Check weather.gov for the official text before acting. Alert areas are colored by hazard: red flag and fire weather, flood and flash flood, high wind and wind advisory, winter, freeze and frost, severe thunderstorm and tornado, and other.',
      'Live wind is current 10 meter wind from Open-Meteo on a 6 by 6 grid across the view, in one request after the map stops moving. Arrows point the way the wind blows, labels are mph, and colors run from calm to very strong. Grid values are model output, and a nearby station can read differently. Weather data by Open-Meteo.com (CC BY 4.0).',
      'What\'s here adds one line of current conditions from Open-Meteo: wind direction and speed, gusts, temperature in degrees Fahrenheit, and relative humidity. The line is omitted when the service does not answer.',
    ]),
    section('Elevation', [
      'Shaded terrain, slope, slope aspect, and elevation contours are the U.S. Geological Survey 3D Elevation Program. All start off. Shaded terrain is the National Map shaded-relief service. Slope and slope aspect are computed in your browser from AWS Open Data Terrain Tiles, which are built from 3DEP and other public elevation data, so they draw instantly and nearly flat ground stays clear. Elevation contours are a 3DEP ImageServer map for the current view.',
      'Plant hardiness zones are half-zones from the 2023 USDA Plant Hardiness Zone Map, prepared by the PRISM Climate Group at Oregon State University for the USDA Agricultural Research Service. The layer covers Idaho, Colorado, Utah, and Montana and starts off. The temperature is the 1991–2020 average annual extreme minimum. Boundaries on this map are simplified, and the colors are a colorblind-safe ramp. The legend on the map carries the redistribution note for that simplified display.',
      'What\'s here requests elevation in feet from the Elevation Point Query Service and aspect in degrees from the 3DEP ImageServer. Each line is omitted when that service does not answer. Map & imagery can draw a live USGS 3DEP 1 m hillshade or slope overlay, with opacity. What\'s here lists published 1-meter GeoTIFF DEMs and LAZ point clouds at the clicked spot. The files stay on USGS servers.',
    ]),
    section('Estimated plant water use', [
      'A place of use can request OpenET Ensemble evapotranspiration for the latest complete calendar year. The result is in inches and acre-feet.',
      'Show estimated water use sends that request.',
    ]),
    section('Names', (registry.namePolicy || []).map(policy => {
      const state = stateName(policy.state, states)
      return `${state}: ${policy.terms}`
    })),
    section('Published accounting', [
      'The record panel can show published accounting for Idaho water districts included in the accounting index. Measured history comes from IDWR WaterServices. The index stores each district page.',
    ]),
  ]

  return { intro, sections, sources: sourceList(layers, registry.disputeSources) }
}

export function sourceList(layers: AboutLayerRef[], disputeSources: AboutDisputeSource[] = []): AboutSource[] {
  const grouped = new Map<string, AboutLayerRef[]>()
  for (const layer of layers) {
    if (layer.ready === false) continue
    const href = cleanUrl(layer.sourceUrl)
    if (!href) continue
    const rows = grouped.get(href) || []
    rows.push(layer)
    grouped.set(href, rows)
  }
  const extraByHref = new Map(EXTRA_SOURCES.map(source => [source.href, source]))
  const sources: AboutSource[] = []
  for (const [href, rows] of grouped) {
    const extra = extraByHref.get(href)
    if (extra && rows.every(row => row.id === 'water-curtailment')) {
      sources.push(extra)
      continue
    }
    const publisher = rows.find(row => row.attribution?.trim())?.attribution?.trim() || 'Publisher'
    const labels = rows.length === 1
      ? [datasetLabel(rows[0])]
      : [...new Set(rows.map(row => row.version?.replace(/\.$/, '').trim() || datasetLabel(row)))]
    sources.push({ publisher, dataset: labels.join('; '), href })
  }
  const seen = new Set(sources.map(source => source.href))
  for (const extra of EXTRA_SOURCES) {
    if (seen.has(extra.href)) continue
    seen.add(extra.href)
    sources.push(extra)
  }
  for (const source of disputeSources) {
    const href = (source.url || '').trim()
    if (!/^https:\/\//.test(href) || seen.has(href)) continue
    seen.add(href)
    sources.push({ publisher: source.title, dataset: source.title, href })
  }
  sources.sort((a, b) => a.publisher.localeCompare(b.publisher) || a.dataset.localeCompare(b.dataset))
  return sources
}

export function aboutPlainText(doc: AboutDocument): string {
  const parts = [...doc.intro]
  for (const block of doc.sections) {
    parts.push(block.title, ...block.paragraphs)
  }
  parts.push('Sources')
  for (const source of doc.sources) {
    parts.push(`${source.publisher} ${source.dataset} ${source.href}`)
  }
  parts.push('License', PROJECT_LICENSE.label, PROJECT_LICENSE.href, PROJECT_LICENSE.fileHref)
  return parts.join('\n')
}

export function fillAbout(host: HTMLElement, doc: AboutDocument): void {
  host.replaceChildren()
  for (const text of doc.intro) {
    const paragraph = document.createElement('p')
    paragraph.textContent = text
    host.append(paragraph)
  }
  for (const block of doc.sections) {
    const sectionEl = document.createElement('section')
    const heading = document.createElement('h2')
    heading.textContent = block.title
    sectionEl.append(heading)
    for (const text of block.paragraphs) {
      const paragraph = document.createElement('p')
      paragraph.textContent = text
      sectionEl.append(paragraph)
    }
    host.append(sectionEl)
  }
  const sources = document.createElement('section')
  sources.setAttribute('aria-labelledby', 'about-sources-heading')
  const heading = document.createElement('h2')
  heading.id = 'about-sources-heading'
  heading.textContent = 'Sources'
  sources.append(heading)
  const lead = document.createElement('p')
  lead.textContent = 'Each link is the publisher page or the dataset service for that layer.'
  sources.append(lead)
  const byPublisher = new Map<string, AboutSource[]>()
  for (const source of doc.sources) {
    const rows = byPublisher.get(source.publisher) || []
    rows.push(source)
    byPublisher.set(source.publisher, rows)
  }
  for (const [publisher, rows] of byPublisher) {
    const name = document.createElement('h3')
    name.textContent = publisher
    const list = document.createElement('ul')
    for (const source of rows) {
      const item = document.createElement('li')
      const link = document.createElement('a')
      link.href = source.href
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = source.dataset
      item.append(link)
      list.append(item)
    }
    sources.append(name, list)
  }
  host.append(sources)

  const license = document.createElement('section')
  license.setAttribute('aria-labelledby', 'about-license-heading')
  const licenseHeading = document.createElement('h2')
  licenseHeading.id = 'about-license-heading'
  licenseHeading.textContent = 'License'
  const licenseLead = document.createElement('p')
  licenseLead.append('This map is published under ')
  const licenseLink = document.createElement('a')
  licenseLink.href = PROJECT_LICENSE.href
  licenseLink.target = '_blank'
  licenseLink.rel = 'noopener noreferrer'
  licenseLink.textContent = PROJECT_LICENSE.label
  licenseLead.append(licenseLink, '.')
  const licenseFile = document.createElement('p')
  const fileLink = document.createElement('a')
  fileLink.href = PROJECT_LICENSE.fileHref
  fileLink.textContent = 'LICENSE'
  licenseFile.append('Full terms: ', fileLink, '.')
  license.append(licenseHeading, licenseLead, licenseFile)
  host.append(license)
}
