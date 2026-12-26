import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseShare } from './share'
import {
  accessDetailRows,
  featuresFromEsri,
  firstHttpsUrl,
  geometryFromPaths,
  geometryFromPoint,
  geometryFromRings,
  managerLabel,
  outlineOffsetDegrees,
  pointQueryUrl,
  polygonsInView,
  recordFromPayload,
  safeHttpsUrl,
  viewQueryUrl,
} from './huntAccess'

describe('hunting units and public access', () => {
  it('reads a unit page out of a published anchor and rejects other schemes', () => {
    expect(firstHttpsUrl('<a href="https://idfg.idaho.gov/node/76920" target="_top">Unit 50</a>')).toBe('https://idfg.idaho.gov/node/76920')
    expect(safeHttpsUrl('javascript:alert(1)')).toBe('')
    expect(safeHttpsUrl('http://example.com/unit')).toBe('')
  })

  it('names Idaho unit 50 and keeps the service link', () => {
    const record = recordFromPayload('id-gmu', {
      features: [{
        attributes: {
          NAME: '50',
          Elk_Zone: 'Pioneer',
          regular_deer_url: '<a href="https://idfg.idaho.gov/node/76920" target="_top">Unit 50</a>',
        },
      }],
    })
    expect(record).toMatchObject({
      unit: '50',
      label: '50',
      note: 'Pioneer',
      noteLabel: 'Elk zone',
      href: 'https://idfg.idaho.gov/node/76920',
      agency: 'Idaho Fish and Game',
    })
    expect(accessDetailRows(record || {})).toEqual([
      { label: 'Unit', value: '50' },
      { label: 'Program', value: 'Game management unit' },
      { label: 'Elk zone', value: 'Pioneer' },
    ])
  })

  it('asks each state service for the current view and not for contact names', () => {
    expect(polygonsInView('hunt', 9, 2)).toBe(true)
    expect(polygonsInView('hunt', 4, 2)).toBe(false)
    expect(polygonsInView('access', 9, 2)).toBe(true)
    expect(polygonsInView('access', 9, 6)).toBe(false)
    expect(outlineOffsetDegrees(11)).toBeLessThan(outlineOffsetDegrees(8))
    const url = viewQueryUrl('id-gmu', -114.2, 43.2, -112.8, 44, 0.006) || ''
    expect(url).toContain('Hunting/MapServer/3/query')
    expect(url).toContain('NAME')
    expect(url).not.toContain('ContactName')
    expect(url).not.toContain('created_user')
    const access = new URL(pointQueryUrl('id-access', -113.5, 43.6) || 'https://example.invalid/')
    expect(access.searchParams.get('where')).toBe("ACTIVE='Y'")
    expect(access.searchParams.get('outFields')).not.toContain('ContactName')
    const trust = new URL(pointQueryUrl('co-trust', -106, 39.5) || 'https://example.invalid/')
    expect(trust.searchParams.get('where')).toBe("PropType='STL'")
    const wiha = new URL(pointQueryUrl('ks-wiha', -99.3, 38.5) || 'https://example.invalid/')
    expect(wiha.searchParams.get('outFields')).not.toContain('POINTOFCONTACT')
    expect(wiha.searchParams.get('outFields')).not.toContain('BIOLOGIST')
    expect(wiha.searchParams.get('where')).toContain('YEARCONTRACTENDS')
    expect(recordFromPayload('ks-wiha', {
      features: [{ attributes: { AREAID: 34202, ACRES: 160, SPECIES1: 'Deer', COUNTY: 'Ottawa', CONTRACTTYPE: 'Sept. 1 - Jan. 31' } }],
    })).toMatchObject({ unit: '34202', acres: '160', agency: 'Kansas Department of Wildlife and Parks' })
    expect(recordFromPayload('ok-wma', {
      features: [{ attributes: { WMANAME: 'Altus Lugert Wildlife Management Area', SHORTNAME: 'Altus - Lugert', ACRES: 3681, REGION: 'Southwest' } }],
    })).toMatchObject({ name: 'Altus Lugert Wildlife Management Area', label: 'Altus - Lugert' })
    expect(recordFromPayload('ne-belf', {
      features: [{ attributes: { STR: '16-05-09W', Plat_ID: 'Adams 1', FieldRep: 'Johnson' } }],
    })).toMatchObject({ name: 'Adams 1', unit: '16-05-09W' })
    expect(JSON.stringify(recordFromPayload('ne-belf', {
      features: [{ attributes: { STR: '16-05-09W', Plat_ID: 'Adams 1', FieldRep: 'Johnson' } }],
    }))).not.toContain('Johnson')
    expect(viewQueryUrl('blm-sma', -114, 43, -113, 44, 0.01)).toBeNull()
  })

  it('builds a polygon from a clockwise exterior and a hole', () => {
    const geometry = geometryFromRings([
      [[0, 0], [0, 2], [2, 2], [2, 0], [0, 0]],
      [[0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5], [0.5, 0.5]],
    ])
    expect(geometry?.type).toBe('Polygon')
    if (geometry?.type === 'Polygon') expect(geometry.coordinates).toHaveLength(2)
  })

  it('labels the surface manager and skips an empty answer', () => {
    expect(managerLabel('PVT')).toBe('Private')
    expect(managerLabel('USFS')).toBe('U.S. Forest Service')
    expect(managerLabel('ST')).toBe('State')
    expect(managerLabel('BLM')).toBe('BLM')
    const record = recordFromPayload('blm-sma', {
      features: [{ attributes: { ADMIN_AGENCY_CODE: 'PVT', ADMIN_UNIT_NAME: null } }],
    })
    expect(record).toMatchObject({ manager: 'Private', program: 'Surface Management Agency' })
    expect(recordFromPayload('blm-sma', { features: [] })).toBeNull()
  })

  it('keeps Colorado, Montana, and Utah unit fields and the access rules link', () => {
    expect(recordFromPayload('co-gmu', { features: [{ attributes: { GMUID: 44, COUNTY: 'EAGLE' } }] }))
      .toMatchObject({ unit: '44', name: 'Eagle' })
    expect(recordFromPayload('mt-hunt', {
      features: [{
        attributes: {
          DISTRICT: '388',
          DEERWEBPAGE: 'https://myfwp.mt.gov/fwpPub/speciesHuntingGuide?regsSpeciesCd=DEER&district=388',
          ELKWEBPAGE: 'https://myfwp.mt.gov/fwpPub/speciesHuntingGuide?regsSpeciesCd=EL&district=388',
          REGYEAR: '2026',
        },
      }],
    })).toMatchObject({
      unit: '388',
      href: 'https://myfwp.mt.gov/fwpPub/speciesHuntingGuide?regsSpeciesCd=DEER&district=388',
      note: '2026 season',
    })
    expect(recordFromPayload('ut-gmu', {
      features: [{ attributes: { Unit_ID: '16B', Boundary_Name: 'Manti' } }],
    })).toMatchObject({ unit: '16B', name: 'Manti', label: '16B' })
    expect(recordFromPayload('co-trust', {
      features: [{ attributes: { PropName: 'Adelaide STL', Acres: 621.2, CPW_URL: 'https://cpw.state.co.us/state-trust-lands/adelaide' } }],
    })).toMatchObject({
      name: 'Adelaide STL',
      acres: '621',
      href: 'https://cpw.state.co.us/state-trust-lands/adelaide',
    })
    expect(recordFromPayload('id-access', { features: [{ attributes: { NAME: 'Closed tract', ACTIVE: 'N' } }] })).toBeNull()
    expect(recordFromPayload('mt-block', {
      features: [{
        attributes: {
          BMANUM: 12,
          BMANAME: 'North Fork',
          PTYPE: 1,
          PDFMAP: 'https://fwp.mt.gov/binaries/content/assets/fwp/example.pdf',
        },
      }],
    })).toMatchObject({
      name: 'North Fork',
      note: 'Hunter requests permission',
      href: 'https://fwp.mt.gov/binaries/content/assets/fwp/example.pdf',
    })
  })

  it('turns a view response into labeled polygons', () => {
    const collection = featuresFromEsri('id-gmu', {
      features: [{
        attributes: { NAME: '050', Elk_Zone: 'Pioneer' },
        geometry: { rings: [[[-114, 43], [-114, 44], [-113, 44], [-113, 43], [-114, 43]]] },
      }, {
        attributes: { NAME: '' },
        geometry: { rings: [[[-114, 43], [-114, 44], [-113, 44], [-113, 43], [-114, 43]]] },
      }],
    })
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties).toMatchObject({ unit: '50', label: '50' })
    expect(collection.features[0].geometry.type).toBe('Polygon')
  })

  it('keeps published Nevada unit labels and Wyoming area names', () => {
    expect(recordFromPayload('nv-hunt', {
      features: [{ attributes: { display_name: '051', is_open: 'false', is_active: 'true' } }],
    })).toMatchObject({ unit: '051', label: '051', note: 'Closed' })
    expect(recordFromPayload('az-gmu', {
      features: [{ attributes: { GMUNAME: '10', REG_NAME: 'Flagstaff, Kingman', ACRES: 1440798, AGFDLink: '<a href="http://www.azgfd.gov/h_f/hunting_units_10.shtml">Unit 10</a>', HUNT: 'Elk', created_us: 'Hidden' } }],
    })).toMatchObject({
      unit: '10',
      label: '10',
      name: 'Flagstaff, Kingman',
      href: 'https://www.azgfd.gov/h_f/hunting_units_10.shtml',
    })
    const walk = recordFromPayload('wy-walkin', {
      features: [{ attributes: { WIH_Name: 'Example Walk-in', WIA_NO: '12', Species: 'Elk', AccessDates: 'Sep 1 – Oct 31', Acres: 400, COORD: 'Pokallus' } }],
    })
    expect(walk).toMatchObject({ name: 'Example Walk-in', label: 'Example Walk-in', unit: '12' })
    expect(JSON.stringify(walk)).not.toContain('Pokallus')
  })

  it('reads the verified access programs and skips closed or non-public records', () => {
    expect(recordFromPayload('or-access', {
      features: [{ attributes: { Full_name: 'Alvord Access Area', NAME: 'Alvord', Acres: 3523.3, OpenAccess: 1 } }],
    })).toMatchObject({ name: 'Alvord Access Area', acres: '3,523' })
    expect(recordFromPayload('or-wildlife', {
      features: [{ attributes: { AreaName: 'Wenaha', TractName: ' ', GIS_acres: 11234.9, OpenAccess: 1 } }],
    })).toMatchObject({ name: 'Wenaha', acres: '11,235' })
    expect(recordFromPayload('nv-wma', {
      features: [{ attributes: { WMA_NAME: 'Carson Lake Pasture', STATUS: 'Pending' } }],
    })).toBeNull()
    expect(recordFromPayload('nv-wma', {
      features: [{ attributes: { WMA_NAME: 'Mason Valley', WMA_CODE: ' ', STATUS: 'Designated', GISACRES: 1200 } }],
    })).toMatchObject({ name: 'Mason Valley', note: 'Designated', acres: '1,200', unit: '' })
    expect(recordFromPayload('ia-hunt', {
      features: [{ attributes: { AREA_NAME: 'Adair Wildlife Area', MANAGE: 'Iowa DNR', County: 'Adair', Acres: 120, Hunt_Atlas_Link: 'https://test-8.iowadnr.gov/maps/huntingatlas', Atlas_Link: 'https://www.arcgis.com/apps/webappviewer/index.html?id=f9161b90cddb4fcfb35a96901882a4b7' } }],
    })).toMatchObject({ name: 'Adair Wildlife Area', acres: '120', href: 'https://www.arcgis.com/apps/webappviewer/index.html?id=f9161b90cddb4fcfb35a96901882a4b7' })
    expect(recordFromPayload('in-wma', {
      features: [{ attributes: { unitname: 'Example FWA', manager: 'DNR STATE PARKS', acres: 10 } }],
    })).toBeNull()
    expect(recordFromPayload('mo-wma', {
      features: [{ attributes: { Area_Name: 'Fountain Grove CA', OFF_Name: 'Fountain Grove Conservation Area', County: 'Linn', Acreage: 100, Public_Site: 'Y', Display: 'Y' } }],
    })).toMatchObject({ name: 'Fountain Grove Conservation Area', note: 'Linn' })
    expect(recordFromPayload('mn-rim', {
      features: [{ attributes: { ease_num: '12-34', ease_acres: 40, swcd_name: 'Rice', ease_type: 'RIM' } }],
    })).toMatchObject({ name: 'RIM 12-34', acres: '40' })
    expect(recordFromPayload('id-fish', {
      features: [{ attributes: { site_name: 'Moyie River', status: 'Inactive', public_info_notes: 'Hidden' } }],
    })).toBeNull()
    const site = recordFromPayload('id-fish', {
      features: [{ attributes: { site_name: 'C.J. Strike', status: 'Active', county: 'Owyhee', fishing_boating: 'Fishing' } }],
    })
    expect(site).toMatchObject({ name: 'C.J. Strike', note: 'Fishing, Owyhee County' })
    expect(recordFromPayload('blm-access', {
      features: [{ attributes: { GEO_NAME: 'Red Canyon Trail', LEGAL_USE_TYPE: 'Road', ACS_RGHTS_TYPE: 'Agency', PRPRTY_INTRST_TYPE: 'Access Easement' } }],
    })).toBeNull()
    expect(recordFromPayload('blm-access', {
      features: [{ attributes: { GEO_NAME: 'Red Canyon Trail', LEGAL_USE_TYPE: 'Road', ACS_RGHTS_TYPE: 'Public', PRPRTY_INTRST_TYPE: 'Access Easement' } }],
    })).toMatchObject({ name: 'Red Canyon Trail', program: 'Public access easement', note: 'Road' })
    expect(recordFromPayload('fl-wma', {
      features: [{ attributes: { NAME: 'Rock Springs Run Wildlife Management Area', TYPE: 'Wildlife Management Area', AREA_SQMI: 21.9, WEBSITE: 'http://myfwc.com/viewing/recreation/wmas/cooperative/rock-springs-run/' } }],
    })).toMatchObject({
      name: 'Rock Springs Run Wildlife Management Area',
      href: 'https://myfwc.com/viewing/recreation/wmas/cooperative/rock-springs-run/',
    })
    expect(recordFromPayload('nc-gamelands', {
      features: [{ attributes: { GML_HAB: 'Alligator River', SUM_ACRES: 24438.9, GameLandID: 2 } }],
    })).toMatchObject({ name: 'Alligator River', unit: '2', acres: '24,439' })
    expect(recordFromPayload('sc-lands', {
      features: [{ attributes: { PropertyName: 'Closed tract', PublicAccess: 'Closed' } }],
    })).toBeNull()
    expect(recordFromPayload('va-wma', {
      features: [{ attributes: { WMA_NAME: 'Amelia', ACRES: 2082, URL: 'https://www.dgif.virginia.gov/wma/amelia/' } }],
    })).toMatchObject({ name: 'Amelia', href: 'https://www.dgif.virginia.gov/wma/amelia/' })
    expect(recordFromPayload('co-walkin', {
      features: [{ attributes: { COVER: 'Grass', CLOSEDATE: 'End of February', BigGame: 'Y', URL: 'https://cpw.state.co.us/hunting/walk-access-program' } }],
    })).toMatchObject({
      name: 'Walk-in access',
      href: 'https://cpw.state.co.us/hunting/walk-access-program',
      note: 'Grass, End of February, Big game',
    })
    expect(recordFromPayload('co-swa', {
      features: [{ attributes: { PropName: 'Colorado River Island SWA', PropType: 'SWA', Acres: 67.3, CPW_URL: 'https://cpw.state.co.us/state-wildlife-areas/colorado-river-island-swa' } }],
    })).toMatchObject({
      name: 'Colorado River Island SWA',
      program: 'State wildlife area',
      acres: '67',
      href: 'https://cpw.state.co.us/state-wildlife-areas/colorado-river-island-swa',
    })
    expect(recordFromPayload('co-swa', {
      features: [{ attributes: { PropName: 'Rifle Gap', PropType: 'SP', Acres: 10 } }],
    })).toBeNull()
    expect(recordFromPayload('mt-fas', {
      features: [{ attributes: { NAME: 'Glen Lake', ACRES: 1.7, WEB_PAGE: 'https://myfwp.mt.gov/fishMT/fas/39753961' } }],
    })).toMatchObject({ name: 'Glen Lake', href: 'https://myfwp.mt.gov/fishMT/fas/39753961' })
    expect(recordFromPayload('wy-paa', {
      features: [{ attributes: { PAA_Name: 'Grayrocks Reservoir', Acres: 5584 } }],
    })).toMatchObject({ name: 'Grayrocks Reservoir', acres: '5,584' })
    expect(recordFromPayload('nm-gmu', {
      features: [{ attributes: { GMU: '34', ACRES: 1200.4, GMU_PDF: 'https://wildlife.dgf.nm.gov/wp-content/uploads/2014/06/gmu-34.pdf', BearZone: 2 } }],
    })).toMatchObject({ unit: '34', label: '34', acres: '1,200', note: 'Bear zone 2' })
    expect(recordFromPayload('nm-trust', {
      features: [{ attributes: { Township: '0010N', Range: '0020W', Section: '18', SUM_ParcelAcreageSurf: 673.64 } }],
    })).toMatchObject({ name: '0010N 0020W 18', acres: '674' })
    expect(recordFromPayload('nm-access', {
      features: [{ attributes: { ID: 101, Mode: 'DRIVE', Status: 'Closed', Structure: 'Gate' } }],
    })).toBeNull()
    expect(recordFromPayload('nm-access', {
      features: [{ attributes: { ID: 101, Mode: 'DRIVE', Status: 'Open', Structure: 'Gate' } }],
    })).toMatchObject({ name: 'Gate, DRIVE', unit: '101', note: 'DRIVE' })
    expect(recordFromPayload('ca-deer', {
      features: [{ attributes: { ZONE_LTR: 'X', Zone_Nam: 'X3b', sqmi: 1543.1 } }],
    })).toMatchObject({ unit: 'X3b', label: 'X3b', name: 'Zone X', agency: 'California Department of Fish and Wildlife' })
    expect(recordFromPayload('ca-wildlife', {
      features: [{ attributes: { PROP_NAME: 'Gray Lodge Wildlife Area', PROP_TYPE: 'Wildlife Area', ACCESS: 'Open', LINK: 'https://wildlife.ca.gov/Lands/Places-to-Visit/Gray-Lodge-WA' } }],
    })).toMatchObject({ name: 'Gray Lodge Wildlife Area', note: 'Open', href: 'https://wildlife.ca.gov/Lands/Places-to-Visit/Gray-Lodge-WA' })
    expect(recordFromPayload('ca-reserve', {
      features: [{ attributes: { PROP_NAME: 'Bolsa Chica Ecological Reserve', PROP_TYPE: 'Ecological Reserve', ACCESS: 'Open; Refer to regulations or contact CDFW regional or area office prior to visit.' } }],
    })).toMatchObject({ name: 'Bolsa Chica Ecological Reserve', program: 'Ecological reserve' })
    const access = new URL(pointQueryUrl('ca-access', -121.5, 38.5) || 'https://example.invalid/')
    expect(access.searchParams.get('where')).toBe("PROP_TYPE='Public Access'")
    expect(access.searchParams.get('outFields')).not.toContain('Contact')
    expect(recordFromPayload('wy-wif', {
      features: [{ attributes: { WIF_Name: 'Powder River 2', WaterName: 'North Fork Buffalo Creek', Acres: 270, COORD: 'Hidden' } }],
    })).toMatchObject({ name: 'Powder River 2', note: 'North Fork Buffalo Creek' })
    const wma = recordFromPayload('ut-wma', {
      features: [{ attributes: { Property_N: 'Currant Creek WMA', SUM_Area_ACRES: 4627.6, Manager: 'Hidden' } }],
    })
    expect(wma).toMatchObject({ name: 'Currant Creek WMA', acres: '4,628' })
    expect(JSON.stringify(wma)).not.toContain('Hidden')
    expect(recordFromPayload('wa-gmu', {
      features: [{ attributes: { GMU_Num: 568, GMU_Name: 'Washougal', WDFWReg_Num: 5 } }],
    })).toMatchObject({ unit: '568', name: 'Washougal', label: '568', note: 'Region 5' })
    expect(recordFromPayload('wa-access', {
      features: [{ attributes: { PLHOName: 'Dodd Road', ProjectTypeName: 'Feel Free to Hunt', GMUName: 149, HuntFeatureType: 2 } }],
    })).toMatchObject({ name: 'Dodd Road', program: 'Feel Free to Hunt', unit: '149' })
    expect(recordFromPayload('wa-access', {
      features: [{ attributes: { PLHOName: 'Safety', ProjectTypeName: 'Feel Free to Hunt', HuntFeatureType: 3 } }],
    })).toBeNull()
    const wla = recordFromPayload('wa-wla', {
      features: [{ attributes: { WLA_Name: 'Oak Creek', AccessTypeIDDesc: 'Wildlife area', Contact: 'Hidden' } }],
    })
    const azWma = recordFromPayload('az-wma', {
      features: [{ attributes: { MasterName: 'Alamo Wildlife Area', PropertyType: 'WA', hunting: 'Yes, Possible Restrictions', created_user: 'Hidden' } }],
    })
    expect(azWma).toMatchObject({ name: 'Alamo Wildlife Area', note: 'Yes, Possible Restrictions' })
    expect(JSON.stringify(azWma)).not.toContain('Hidden')
    expect(recordFromPayload('az-wma', {
      features: [{ attributes: { MasterName: 'Office', PropertyType: 'O' } }],
    })).toBeNull()
    expect(recordFromPayload('az-trust', {
      features: [{ attributes: { id: 'a07t0000002vwf5AAA', acres: 640, legaldescription: 'ALL', openstatus: 'Y' } }],
    })).toMatchObject({ unit: 'a07t0000002vwf5AAA', acres: '640' })
    expect(wla).toMatchObject({ name: 'Oak Creek', note: 'Wildlife area' })
    expect(JSON.stringify(wla)).not.toContain('Hidden')
    expect(recordFromPayload('wa-dnr', {
      features: [{ attributes: { PARCEL_NM: 'Capitol Forest', SURFACE_TRUST_NM: 'State Forest', COUNTY_NM: 'Thurston' } }],
    })).toMatchObject({ name: 'Capitol Forest', note: 'State Forest, Thurston' })
    expect(JSON.stringify(recordFromPayload('wy-wif', {
      features: [{ attributes: { WIF_Name: 'Powder River 2', COORD: 'Hidden' } }],
    }))).not.toContain('Hidden')
  })

  it('draws easement lines and fishing access points', () => {
    expect(geometryFromPaths([[[-114.4, 43.5], [-114.4, 43.5], [-114.3, 43.6]]])?.type).toBe('LineString')
    expect(geometryFromPoint(-116.2, 43.6)).toEqual({ type: 'Point', coordinates: [-116.2, 43.6] })
    expect(geometryFromPoint(400, 10)).toBeNull()
    const line = featuresFromEsri('blm-access', {
      features: [{
        attributes: { GEO_NAME: 'Trail', LEGAL_USE_TYPE: 'Road', ACS_RGHTS_TYPE: 'Public', PRPRTY_INTRST_TYPE: 'Access Easement' },
        geometry: { paths: [[[-114.41, 43.51], [-114.3, 43.6]]] },
      }],
    })
    expect(line.features).toHaveLength(1)
    expect(line.features[0].geometry.type).toBe('LineString')
    const point = featuresFromEsri('id-fish', {
      features: [{
        attributes: { site_name: 'Site', status: 'Active', county: 'Elmore' },
        geometry: { x: -116.2, y: 43.6 },
      }],
    })
    expect(point.features).toHaveLength(1)
    expect(point.features[0].geometry).toEqual({ type: 'Point', coordinates: [-116.2, 43.6] })
  })

  it('asks the verified services and leaves contact fields off the query', () => {
    const shown = (url: string) => decodeURIComponent(url.replaceAll('+', ' '))
    const habitat = shown(viewQueryUrl('or-access', -118.6, 42.5, -118.3, 42.8, 0.006) || '')
    expect(habitat).toContain('services.arcgis.com/uUvqNMGPm7axC2dD')
    expect(habitat).toContain('OpenAccess=1')
    expect(habitat).not.toContain('nrimp')
    const walk = shown(viewQueryUrl('wy-walkin', -104.2, 43.8, -104, 44, 0.006) || '')
    expect(walk).toContain('WalkInHuntingBoundaries')
    expect(walk).toContain("Type='Boundary'")
    expect(walk).not.toContain('COORD')
    const hma = shown(viewQueryUrl('wy-hma', -107.2, 44.7, -106.9, 45, 0.006) || '')
    expect(hma).toContain('HunterManagementAreaBoundaries')
    expect(hma).not.toContain('Coord')
    const fishing = shown(viewQueryUrl('wy-wif', -107.3, 43.4, -107.1, 43.5, 0.006) || '')
    expect(fishing).toContain('WalkInFishingBoundaries')
    expect(fishing).not.toContain('COORD')
    const easement = shown(viewQueryUrl('blm-access', -114.5, 43.4, -114.2, 43.7, 0.006) || '')
    expect(easement).toContain('BLM_Natl_PLAD_Line')
    expect(easement).toContain("PRPRTY_INTRST_TYPE='Access Easement'")
    expect(easement).not.toContain('NOTES')
    expect(easement).not.toContain('GRANTOR')
    const sites = shown(viewQueryUrl('id-fish', -116.4, 43.4, -115.9, 43.8, 0.002) || '')
    expect(sites).toContain('IDFG_Fishing_and_Boating_Access_Sites_Public')
    expect(sites).toContain("status='Active'")
    expect(sites).not.toContain('public_info_notes')
    const nevada = shown(viewQueryUrl('nv-wma', -119.4, 38.7, -119, 39.1, 0.006) || '')
    expect(nevada).toContain('NDOWWMAs')
    expect(nevada).toContain('Designated')
    expect(nevada).not.toContain('Pending')
    const arizona = shown(viewQueryUrl('az-gmu', -112.2, 34.4, -111.8, 34.8, 0.006) || '')
    expect(arizona).toContain('Game_Management_Units')
    expect(arizona).toContain('GMUNAME')
    expect(arizona).not.toContain('created_us')
    const trust = shown(viewQueryUrl('az-trust', -112.2, 34.4, -111.8, 34.8, 0.006) || '')
    expect(trust).toContain('Arizona_State_Trust_Land_Parcels')
    expect(trust).not.toContain('comments')
    const washington = shown(viewQueryUrl('wa-gmu', -121.2, 46.6, -120.8, 47, 0.006) || '')
    expect(washington).toContain('LocatorsWM/MapServer/5/query')
    expect(washington).toContain('GMU_Num')
    const access = shown(viewQueryUrl('wa-access', -120.6, 46.6, -120.2, 47, 0.006) || '')
    expect(access).toContain('HOPubMapService1/MapServer/2/query')
    expect(access).toContain('Feel Free to Hunt')
    expect(access).toContain('Register to Hunt')
    expect(access).not.toContain('Contact')
    const wla = shown(viewQueryUrl('wa-wla', -120.6, 46.6, -120.2, 47, 0.006) || '')
    expect(wla).toContain('HOReferenceService/MapServer/6/query')
    expect(wla).not.toContain('Contact')
    const dnr = shown(viewQueryUrl('wa-dnr', -123.2, 46.8, -122.8, 47.2, 0.006) || '')
    expect(dnr).toContain('WADNR_PUBLIC_Managed_Lands/MapServer/1/query')
    expect(dnr).not.toContain('TIMBER_OWNER_NM')
    const nmGmu = shown(viewQueryUrl('nm-gmu', -106.2, 35.0, -105.8, 35.4, 0.006) || '')
    expect(nmGmu).toContain('NMDGF_Game_Management_Units')
    expect(nmGmu).toContain('GMU')
    const nmTrust = shown(viewQueryUrl('nm-trust', -106.2, 35.0, -105.8, 35.4, 0.006) || '')
    expect(nmTrust).toContain('LandStatus_t')
    expect(nmTrust).not.toContain('owner')
    const nmAccess = shown(viewQueryUrl('nm-access', -106.2, 35.0, -105.8, 35.4, 0.006) || '')
    expect(nmAccess).toContain('Hunting_')
    expect(nmAccess).toContain("Status='Open'")
  })

  it('registers the hunting group off by default, with a source for each layer', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      groups: Array<{ id: string; title: string; open?: boolean }>
      layers: Array<{ id: string; group?: string; defaultOn?: boolean; sourceUrl?: string; license?: string; attribution?: string }>
    }
    expect(registry.groups.find(group => group.id === 'hunting')).toMatchObject({
      title: 'Hunting & Wildlife',
      open: false,
    })
    const ids = [
      'id-gmu', 'co-gmu', 'mt-hunt', 'ut-gmu', 'or-wmu', 'nv-hunt', 'wy-elk', 'az-gmu', 'wa-gmu', 'nm-gmu',
      'ca-deer', 'blm-sma', 'id-access', 'co-trust', 'co-swa', 'mt-block', 'or-access', 'wy-walkin', 'wy-hma',
      'or-wildlife', 'nv-wma', 'co-walkin', 'wy-paa', 'wy-wif', 'mt-fas', 'id-fish', 'ut-wma', 'blm-access',
      'az-wma', 'az-trust', 'wa-access', 'wa-wla', 'wa-dnr', 'nm-trust', 'nm-access', 'ca-wildlife',
      'ca-reserve', 'ca-access',
      'ia-hunt', 'mn-wma', 'wi-access', 'il-hunt', 'in-wma', 'oh-wma', 'mi-hunt', 'mo-wma',
      'ks-wiha', 'nd-plots', 'nd-wma', 'sd-gpa', 'ne-ofw', 'tx-hunt', 'ok-wma', 'tx-psf', 'nd-trust', 'sd-spl', 'ne-belf',
      'fl-wma', 'ga-wma', 'nc-gamelands', 'sc-lands', 'va-wma', 'tn-wma', 'ar-wma', 'al-wma', 'fl-conservation',
    ]
    for (const id of ids) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toMatchObject({ group: 'hunting', defaultOn: false })
      expect(layer?.sourceUrl, id).toMatch(/^https:\/\//)
      expect(layer?.license, id).toBeTruthy()
      expect(layer?.attribution, id).toBeTruthy()
    }
  })

  it('leaves every hunting and access layer off on a fresh load with no hash', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      layers: Array<{ id: string; group?: string; defaultOn?: boolean }>
    }
    const hunting = registry.layers.filter(layer => layer.group === 'hunting')
    expect(hunting.map(layer => layer.id).sort()).toEqual([
      'al-wma', 'ar-wma', 'az-gmu', 'az-trust', 'az-wma', 'blm-access', 'blm-gtlf', 'blm-sma', 'ca-access', 'ca-deer', 'ca-reserve',
      'ca-wildlife', 'co-gmu', 'co-migration', 'co-sage-grouse', 'co-swa', 'co-trust', 'co-walkin', 'co-winter-elk', 'co-winter-moose',
      'co-winter-mule-deer', 'co-winter-pronghorn', 'ia-hunt', 'id-access', 'id-fish', 'id-gmu', 'id-migration', 'id-sage-grouse',
      'il-hunt', 'in-wma', 'mi-hunt', 'mn-wma', 'mo-wma',
      'mt-block', 'mt-fas', 'mt-hunt', 'mt-sage-grouse', 'mt-winter-elk', 'mt-winter-moose',
      'mt-winter-mule-deer', 'mt-winter-pronghorn', 'nifc-fires', 'nm-access', 'nm-gmu', 'nm-trust', 'nv-hunt', 'nv-wma',
      'nwi-wetlands', 'oh-wma', 'or-access', 'or-wildlife', 'or-wmu', 'usfs-mvum', 'usfws-critical-habitat', 'ut-gmu', 'ut-sage-grouse', 'ut-winter-elk', 'ut-winter-moose',
      'ut-winter-mule-deer', 'ut-winter-pronghorn', 'ut-wma', 'wa-access', 'wa-dnr', 'wa-gmu', 'wa-wla',
      'wi-access',
      'fl-conservation', 'fl-wma', 'ga-wma', 'nc-gamelands', 'sc-lands', 'tn-wma', 'va-wma',
      'wy-elk', 'wy-hma', 'wy-migration', 'wy-paa', 'wy-walkin', 'wy-wif',
      'ks-wiha', 'nd-plots', 'nd-wma', 'sd-gpa', 'ne-ofw', 'tx-hunt', 'ok-wma', 'tx-psf', 'nd-trust', 'sd-spl', 'ne-belf',
      'usfs-wilderness', 'blm-wilderness', 'blm-wsa', 'usfs-roadless', 'usfs-rec-sites', 'usfs-nfs-trails',
    ].sort())
    const share = parseShare('')
    expect(share.layers).toBeUndefined()
    expect(parseShare('#').layers).toBeUndefined()
    for (const layer of hunting) {
      const on = share.layers ? share.layers.includes(layer.id) : layer.defaultOn === true
      expect(on, layer.id).toBe(false)
    }
  })
})
