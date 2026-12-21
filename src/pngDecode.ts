/**
 * Minimal pure-TypeScript PNG decoder that never touches a canvas.
 *
 * Terrarium packs elevation into the RGB bytes (R*256 + G + B/256 - 32768), so
 * a +/-1 change to Red is a 256 m spike. Privacy browsers (Brave Shields,
 * Firefox resistFingerprinting) add that kind of noise to canvas getImageData(),
 * so the elevation PNGs are decoded here from the raw bytes instead.
 *
 * Supports non-interlaced 8-bit RGB (colorType 2) and RGBA (colorType 6).
 */

export interface DecodedPng {
  /** RGBA bytes, width * height * 4 long. */
  data: Uint8Array
  width: number
  height: number
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function readU32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0
}

async function inflateZlib(input: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('PNG decode needs DecompressionStream')
  const stream = new DecompressionStream('deflate')
  const writer = stream.writable.getWriter()
  // Surface a bad stream through the reader side, not as an unhandled rejection here.
  const written = writer.write(input as BufferSource).then(() => writer.close())
  written.catch(() => {})
  const reader = stream.readable.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    total += value.length
  }
  await written
  const out = new Uint8Array(total)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  return pb <= pc ? b : c
}

/** Reverse the per-scanline filters in place-ish and return the raw pixel rows. */
function unfilter(raw: Uint8Array, width: number, height: number, bpp: number): Uint8Array {
  const stride = width * bpp
  const out = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const src = y * (stride + 1) + 1
    const dst = y * stride
    const prev = dst - stride
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i]
      const a = i >= bpp ? out[dst + i - bpp] : 0
      const b = y > 0 ? out[prev + i] : 0
      const c = y > 0 && i >= bpp ? out[prev + i - bpp] : 0
      let v: number
      switch (filter) {
        case 0: v = x; break
        case 1: v = x + a; break
        case 2: v = x + b; break
        case 3: v = x + ((a + b) >> 1); break
        case 4: v = x + paeth(a, b, c); break
        default: throw new Error('Unsupported PNG filter type ' + filter)
      }
      out[dst + i] = v & 0xff
    }
  }
  return out
}

export async function decodePngRgba(bytes: ArrayBuffer | Uint8Array): Promise<DecodedPng> {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  if (b.length < 8 || SIGNATURE.some((v, i) => b[i] !== v)) throw new Error('Not a PNG: bad signature')

  let width = 0
  let height = 0
  let colorType = -1
  let sawHeader = false
  let sawEnd = false
  const idat: Uint8Array[] = []
  let idatLength = 0

  let o = 8
  while (o + 8 <= b.length) {
    const length = readU32(b, o)
    const type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7])
    const body = o + 8
    if (body + length + 4 > b.length) throw new Error('Truncated PNG chunk ' + type)
    if (type === 'IHDR') {
      if (length < 13) throw new Error('Bad PNG IHDR')
      width = readU32(b, body)
      height = readU32(b, body + 4)
      const bitDepth = b[body + 8]
      colorType = b[body + 9]
      const compression = b[body + 10]
      const filter = b[body + 11]
      const interlace = b[body + 12]
      if (compression !== 0 || filter !== 0) throw new Error('Unsupported PNG compression or filter method')
      if (interlace !== 0) throw new Error('Interlaced PNG is not supported')
      if (bitDepth !== 8) throw new Error('Unsupported PNG bit depth ' + bitDepth)
      if (colorType !== 2 && colorType !== 6) throw new Error('Unsupported PNG color type ' + colorType)
      if (width === 0 || height === 0 || width * height > 1 << 26) throw new Error('Bad PNG dimensions')
      sawHeader = true
    } else if (type === 'IDAT') {
      if (!sawHeader) throw new Error('PNG IDAT before IHDR')
      idat.push(b.subarray(body, body + length))
      idatLength += length
    } else if (type === 'IEND') {
      sawEnd = true
      break
    }
    o = body + length + 4
  }
  if (!sawHeader) throw new Error('PNG has no IHDR')
  if (!sawEnd && idatLength === 0) throw new Error('PNG has no image data')
  if (idatLength === 0) throw new Error('PNG has no image data')

  const joined = new Uint8Array(idatLength)
  let at = 0
  for (const part of idat) {
    joined.set(part, at)
    at += part.length
  }

  const bpp = colorType === 6 ? 4 : 3
  const raw = await inflateZlib(joined)
  if (raw.length < (width * bpp + 1) * height) throw new Error('PNG image data is too short')
  const pixels = unfilter(raw, width, height, bpp)
  if (bpp === 4) return { data: pixels, width, height }

  const data = new Uint8Array(width * height * 4)
  for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
    data[j] = pixels[i]
    data[j + 1] = pixels[i + 1]
    data[j + 2] = pixels[i + 2]
    data[j + 3] = 255
  }
  return { data, width, height }
}
