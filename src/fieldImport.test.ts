import { describe, expect, it } from 'vitest'
import {
  areaAcres,
  createFieldImport,
  detectFormat,
  fieldFeaturesToGeoJSON,
  fieldFeaturesToGpx,
  kmlColorToHex,
  kmzToKml,
  kindSummary,
  loadFieldImports,
  parseFieldFile,
  parseFieldText,
  parseStoredFieldImports,
  perimeterMiles,
  saveFieldImports,
  trackMiles,
  FIELD_IMPORTS_KEY,
} from './fieldImport'

// Generic western test coordinates: Bozeman, MT and Grand Mesa, CO.
const BOZEMAN = { lat: 45.677, lng: -111.0429 }
const GRAND_MESA = { lat: 39.0639, lng: -107.9012 }

const onxKml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>onX Export</name>
  <Style id="elkStyle"><IconStyle><color>ff1400ff</color><Icon><href>https://example.com/icons/elk.png</href></Icon></IconStyle></Style>
  <StyleMap id="campMap"><Pair><key>normal</key><styleUrl>#campStyle</styleUrl></Pair><Pair><key>highlight</key><styleUrl>#campStyle</styleUrl></Pair></StyleMap>
  <Style id="campStyle"><IconStyle><color>ff00a5ff</color></IconStyle></Style>
  <Style id="trackStyle"><LineStyle><color>ffff0000</color><width>3</width></LineStyle></Style>
  <Style id="areaStyle"><LineStyle><color>ff00ff00</color></LineStyle><PolyStyle><color>7d00ffff</color></PolyStyle></Style>
  <Folder>
    <name>Elk Season</name>
    <Placemark>
      <name>Big bull</name>
      <description><![CDATA[<p>Bugling at dusk</p>]]></description>
      <styleUrl>#elkStyle</styleUrl>
      <ExtendedData><Data name="icon"><value>Elk</value></Data><Data name="color"><value>#ff0014</value></Data></ExtendedData>
      <Point><coordinates>${BOZEMAN.lng},${BOZEMAN.lat},1500</coordinates></Point>
    </Placemark>
    <Placemark>
      <name>Muley buck</name>
      <ExtendedData><Data name="onX_icon"><value>Mule Deer</value></Data></ExtendedData>
      <Point><coordinates>-111.05,45.69,0</coordinates></Point>
    </Placemark>
    <Placemark>
      <name>Glass knob</name>
      <styleUrl>#elkStyle</styleUrl>
      <Point><coordinates>-111.06,45.70,0</coordinates></Point>
    </Placemark>
    <Placemark>
      <name>Base camp</name>
      <styleUrl>#campMap</styleUrl>
      <Point><coordinates>-111.07,45.66,0</coordinates></Point>
    </Placemark>
    <Placemark>
      <name>North ridge cam</name>
      <ExtendedData><SchemaData><SimpleData name="icon">Trail Camera</SimpleData></SchemaData></ExtendedData>
      <Point><coordinates>-111.03,45.68,0</coordinates></Point>
    </Placemark>
    <Placemark>
      <name>Spring</name>
      <ExtendedData><Data name="symbol"><value>Water Source</value></Data></ExtendedData>
      <Point><coordinates>-111.02,45.67,0</coordinates></Point>
    </Placemark>
  </Folder>
  <Placemark>
    <name>Ridge walk</name>
    <styleUrl>#trackStyle</styleUrl>
    <LineString><coordinates>-111.05,45.67,0 -111.04,45.67,0 -111.04,45.68,0</coordinates></LineString>
  </Placemark>
  <Placemark>
    <name>Bedding area</name>
    <styleUrl>#areaStyle</styleUrl>
    <Polygon><outerBoundaryIs><LinearRing><coordinates>
      -107.91,39.06,0 -107.90,39.06,0 -107.90,39.07,0 -107.91,39.07,0 -107.91,39.06,0
    </coordinates></LinearRing></outerBoundaryIs></Polygon>
  </Placemark>
</Document>
</kml>`

describe('KML import', () => {
  const result = parseFieldText(onxKml, 'onx-export.kml')

  it('reads onX-style waypoints with folders, notes, icons, and colors', () => {
    expect(result.format).toBe('kml')
    const waypoints = result.features.filter(f => f.kind === 'waypoint')
    expect(waypoints).toHaveLength(6)
    const bull = waypoints.find(f => f.name === 'Big bull')!
    expect(bull.folder).toBe('Elk Season')
    expect(bull.notes).toBe('Bugling at dusk')
    expect(bull.iconToken).toBe('Elk')
    expect(bull.color).toBe('#ff0014')
    expect(bull.geometry).toEqual({ type: 'Point', coordinates: [BOZEMAN.lng, BOZEMAN.lat] })
    expect(waypoints.find(f => f.name === 'Muley buck')!.iconToken).toBe('Mule Deer')
    expect(waypoints.find(f => f.name === 'North ridge cam')!.iconToken).toBe('Trail Camera')
    expect(waypoints.find(f => f.name === 'Spring')!.iconToken).toBe('Water Source')
  })

  it('falls back to the KML icon href and resolves StyleMaps', () => {
    const knob = result.features.find(f => f.name === 'Glass knob')!
    expect(knob.iconToken).toBe('elk')
    // IconStyle color ff1400ff (aabbggrr) -> #ff0014
    expect(knob.color).toBe('#ff0014')
    const camp = result.features.find(f => f.name === 'Base camp')!
    // campStyle IconStyle color ff00a5ff -> #ffa500
    expect(camp.color).toBe('#ffa500')
  })

  it('reads tracks and polygons with their style colors', () => {
    const track = result.features.find(f => f.kind === 'track')!
    expect(track.name).toBe('Ridge walk')
    expect(track.color).toBe('#0000ff')
    expect(trackMiles(track.geometry)).toBeGreaterThan(1.1)
    expect(trackMiles(track.geometry)).toBeLessThan(1.3)
    const area = result.features.find(f => f.kind === 'area')!
    expect(area.color).toBe('#ffff00')
    expect(area.geometry.type).toBe('Polygon')
    // ~0.01 deg square near 39N: ~865 m x ~1112 m ≈ 238 acres
    expect(areaAcres(area.geometry)).toBeGreaterThan(225)
    expect(areaAcres(area.geometry)).toBeLessThan(250)
    expect(perimeterMiles(area.geometry)).toBeGreaterThan(2.3)
    expect(perimeterMiles(area.geometry)).toBeLessThan(2.6)
    expect(kindSummary(result.features)).toBe('6 waypoints · 1 track · 1 area')
  })

  it('converts KML aabbggrr colors', () => {
    expect(kmlColorToHex('ff1400ff')).toBe('#ff0014')
    expect(kmlColorToHex('7f00ff00')).toBe('#00ff00')
    expect(kmlColorToHex('ffff0000')).toBe('#0000ff')
    expect(kmlColorToHex('')).toBeNull()
  })

  it('handles MultiGeometry and prefixed namespaces', () => {
    const kml = `<kml:kml xmlns:kml="http://www.opengis.net/kml/2.2"><kml:Document><kml:Placemark><kml:name>Combo</kml:name><kml:MultiGeometry>
      <kml:Point><kml:coordinates>-107.9,39.06</kml:coordinates></kml:Point>
      <kml:LineString><kml:coordinates>-107.9,39.06 -107.89,39.07</kml:coordinates></kml:LineString>
    </kml:MultiGeometry></kml:Placemark></kml:Document></kml:kml>`
    const parsed = parseFieldText(kml, 'combo.kml')
    expect(parsed.features.map(f => f.kind).sort()).toEqual(['track', 'waypoint'])
  })
})

describe('GPX import', () => {
  const gpx = `<?xml version="1.0"?>
<gpx version="1.1" creator="Gaia GPS" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxx="http://www.garmin.com/xmlschemas/GpxExtensions/v3">
  <wpt lat="${GRAND_MESA.lat}" lon="${GRAND_MESA.lng}"><name>Camp by the lake</name><sym>Campground</sym><desc>Flat spot</desc></wpt>
  <wpt lat="39.07" lon="-107.89"><name>Truck</name><sym>Parking Area</sym></wpt>
  <wpt lat="39.08" lon="-107.88"><name>TH</name><sym>Trail Head</sym></wpt>
  <wpt lat="39.05" lon="-107.87"><name>Cow elk</name><type>Elk</type><extensions><color>#336699</color></extensions></wpt>
  <trk><name>Mesa loop</name><extensions><gpxx:TrackExtension><gpxx:DisplayColor>DarkRed</gpxx:DisplayColor></gpxx:TrackExtension></extensions>
    <trkseg><trkpt lat="39.06" lon="-107.90"/><trkpt lat="39.07" lon="-107.90"/></trkseg>
    <trkseg><trkpt lat="39.08" lon="-107.91"/><trkpt lat="39.09" lon="-107.91"/></trkseg>
  </trk>
  <rte><name>Access road</name><rtept lat="39.06" lon="-107.95"/><rtept lat="39.06" lon="-107.93"/></rte>
</gpx>`
  const result = parseFieldText(gpx, 'gaia.gpx')

  it('reads waypoints with Garmin/Gaia sym values', () => {
    const wpts = result.features.filter(f => f.kind === 'waypoint')
    expect(wpts).toHaveLength(4)
    expect(wpts.map(f => f.iconToken)).toEqual(['Campground', 'Parking Area', 'Trail Head', 'Elk'])
    expect(wpts[0].notes).toBe('Flat spot')
    expect(wpts[3].color).toBe('#336699')
  })

  it('reads tracks (multi-segment) and routes with colors', () => {
    const tracks = result.features.filter(f => f.kind === 'track')
    expect(tracks).toHaveLength(2)
    expect(tracks[0].geometry.type).toBe('MultiLineString')
    expect(tracks[0].color).toBe('#991b1b')
    // Two ~1.11 km segments ≈ 1.38 mi
    expect(trackMiles(tracks[0].geometry)).toBeGreaterThan(1.3)
    expect(trackMiles(tracks[0].geometry)).toBeLessThan(1.45)
    expect(tracks[1].name).toBe('Access road')
    expect(trackMiles(tracks[1].geometry)).toBeGreaterThan(1)
  })
})

describe('GeoJSON import', () => {
  it('reads points, lines, and polygons with simplestyle colors', () => {
    const gj = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', geometry: { type: 'Point', coordinates: [-111.04, 45.68] }, properties: { name: 'Moose', icon: 'Moose', 'marker-color': '#7e3f00' } },
        { type: 'Feature', geometry: { type: 'LineString', coordinates: [[-111.04, 45.68], [-111.03, 45.68]] }, properties: { name: 'Line', stroke: '#ff0000' } },
        { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[-111.04, 45.68], [-111.03, 45.68], [-111.03, 45.69], [-111.04, 45.68]]] }, properties: { name: 'Shape', fill: '#00ff00', folder: 'Draw' } },
        { type: 'Feature', geometry: { type: 'MultiPoint', coordinates: [[-111.0, 45.6], [-111.01, 45.61]] }, properties: { title: 'Multi' } },
      ],
    }
    const result = parseFieldText(JSON.stringify(gj), 'export.geojson')
    expect(result.format).toBe('geojson')
    expect(kindSummary(result.features)).toBe('3 waypoints · 1 track · 1 area')
    expect(result.features[0].iconToken).toBe('Moose')
    expect(result.features[0].color).toBe('#7e3f00')
    expect(result.features[1].color).toBe('#ff0000')
    expect(result.features[2].color).toBe('#00ff00')
    expect(result.features[2].folder).toBe('Draw')
  })

  it('reports unreadable GeoJSON', () => {
    expect(parseFieldText('{nope', 'x.geojson').errors[0]).toMatch(/could not be read/)
  })
})

function crc32(bytes: Uint8Array): number {
  let crc = ~0
  for (const b of bytes) {
    crc ^= b
    for (let k = 0; k < 8; k += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return ~crc >>> 0
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function makeZip(files: Array<{ name: string; text: string; deflate: boolean }>): Promise<Uint8Array> {
  const enc = new TextEncoder()
  const locals: Uint8Array[] = []
  const centrals: Uint8Array[] = []
  let offset = 0
  for (const file of files) {
    const name = enc.encode(file.name)
    const raw = enc.encode(file.text)
    const data = file.deflate ? await deflateRaw(raw) : raw
    const crc = crc32(raw)
    const local = new Uint8Array(30 + name.length + data.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(8, file.deflate ? 8 : 0, true)
    lv.setUint32(14, crc, true)
    lv.setUint32(18, data.length, true)
    lv.setUint32(22, raw.length, true)
    lv.setUint16(26, name.length, true)
    local.set(name, 30)
    local.set(data, 30 + name.length)
    const central = new Uint8Array(46 + name.length)
    const cv = new DataView(central.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(10, file.deflate ? 8 : 0, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, data.length, true)
    cv.setUint32(24, raw.length, true)
    cv.setUint16(28, name.length, true)
    cv.setUint32(42, offset, true)
    central.set(name, 46)
    locals.push(local)
    centrals.push(central)
    offset += local.length
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0)
  const eocd = new Uint8Array(22)
  const ev = new DataView(eocd.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, files.length, true)
  ev.setUint16(10, files.length, true)
  ev.setUint32(12, cdSize, true)
  ev.setUint32(16, offset, true)
  const total = offset + cdSize + 22
  const out = new Uint8Array(total)
  let p = 0
  for (const part of [...locals, ...centrals, eocd]) {
    out.set(part, p)
    p += part.length
  }
  return out
}

describe('KMZ import', () => {
  it('unzips deflated doc.kml and parses it', async () => {
    const kmz = await makeZip([
      { name: 'files/icon.png', text: 'not really a png', deflate: false },
      { name: 'doc.kml', text: onxKml, deflate: true },
    ])
    expect(detectFormat('anything.bin', kmz)).toBe('kmz')
    const kml = await kmzToKml(kmz)
    expect(kml).toContain('<Placemark>')
    const file = { name: 'onx.kmz', arrayBuffer: async () => kmz.buffer.slice(kmz.byteOffset, kmz.byteOffset + kmz.byteLength) as ArrayBuffer, text: async () => '' }
    const result = await parseFieldFile(file)
    expect(result.format).toBe('kmz')
    expect(kindSummary(result.features)).toBe('6 waypoints · 1 track · 1 area')
  })

  it('reads stored (uncompressed) entries too', async () => {
    const kmz = await makeZip([{ name: 'doc.kml', text: onxKml, deflate: false }])
    expect(await kmzToKml(kmz)).toBe(onxKml)
  })

  it('reports KMZ files without KML', async () => {
    const kmz = await makeZip([{ name: 'readme.txt', text: 'hi', deflate: true }])
    await expect(kmzToKml(kmz)).rejects.toThrow(/No KML/)
  })
})

describe('export and persistence', () => {
  const parsed = parseFieldText(onxKml, 'onx-export.kml')
  const item = createFieldImport('onx-export.kml', 'kml', parsed.features)

  it('exports GeoJSON and GPX that round-trip', () => {
    const gj = JSON.parse(fieldFeaturesToGeoJSON(item.features))
    expect(gj.features).toHaveLength(8)
    const again = parseFieldText(JSON.stringify(gj), 'round.geojson')
    expect(kindSummary(again.features)).toBe('6 waypoints · 1 track · 1 area')
    const gpx = fieldFeaturesToGpx(item.features, () => 'Elk')
    const gpxAgain = parseFieldText(gpx, 'round.gpx')
    expect(gpxAgain.features.filter(f => f.kind === 'waypoint')).toHaveLength(6)
    expect(gpxAgain.features.filter(f => f.kind === 'track').length).toBeGreaterThanOrEqual(1)
    expect(gpxAgain.features.find(f => f.name === 'Big bull')!.folder).toBe('Elk Season')
  })

  it('round-trips through storage', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    expect(saveFieldImports(storage, { version: 1, imports: [item] }).saved).toBe(true)
    const loaded = loadFieldImports(storage)
    expect(loaded.imports).toHaveLength(1)
    expect(loaded.imports[0].features).toHaveLength(8)
    expect(parseStoredFieldImports('garbage').imports).toEqual([])
  })

  it('drops oldest imports when storage quota is exceeded', () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > 2400) throw new Error('QuotaExceededError')
        store.set(k, v)
      },
    }
    const older = createFieldImport('older.kml', 'kml', parsed.features)
    const newer = createFieldImport('newer.kml', 'kml', parsed.features.slice(0, 2))
    const state = { version: 1 as const, imports: [older, newer] }
    const result = saveFieldImports(storage, state)
    expect(result.saved).toBe(true)
    expect(result.dropped).toBe(1)
    expect(state.imports.map(i => i.fileName)).toEqual(['newer.kml'])
    expect(store.has(FIELD_IMPORTS_KEY)).toBe(true)
  })
})
