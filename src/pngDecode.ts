/**
 * Minimal pure-TypeScript PNG decoder and encoder that never touch a canvas.
 *
 * Terrarium packs elevation into the RGB bytes (R*256 + G + B/256 - 32768), so
 * a +/-1 change to Red is a 256 m spike. Privacy browsers (Brave Shields,
 * Firefox resistFingerprinting) add that kind of noise to canvas getImageData(),
 * so the elevation PNGs are decoded here from the raw bytes instead.
 *
 * Encoding derived Slope and Aspect tiles in pure TypeScript also avoids
 * spawning dozens of GPU-backed OffscreenCanvas surfaces while 3D terrain is
 * allocating WebGL framebuffers.
 *
 * Decoder supports non-interlaced 8-bit RGB (colorType 2) and RGBA (colorType 6).
 */

export interface DecodedPng {
  /** RGBA bytes, width * height * 4 long. */
  data: Uint8Array
  width: number
  height: number
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array, start: number, length: number): number {
  let c = 0xffffffff
  const end = start + length
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function readU32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0
}

function writeU32(b: Uint8Array, o: number, v: number): void {
  b[o] = (v >>> 24) & 0xff
  b[o + 1] = (v >>> 16) & 0xff
  b[o + 2] = (v >>> 8) & 0xff
  b[o + 3] = v & 0xff
}

function abortError(): Error {
  return new DOMException('The operation was aborted.', 'AbortError')
}

async function inflateZlib(input: Uint8Array, signal?: AbortSignal): Promise<Uint8Array> {
  if (signal?.aborted) throw abortError()
  if (typeof DecompressionStream === 'undefined') throw new Error('PNG decode needs DecompressionStream')
  const stream = new DecompressionStream('deflate')
  const writer = stream.writable.getWriter()
  // Surface a bad stream through the reader side, not as an unhandled rejection here.
  const written = writer.write(input as BufferSource).then(() => writer.close())
  written.catch(() => {})
  const reader = stream.readable.getReader()
  const onAbort = () => {
    reader.cancel().catch(() => {})
    writer.abort().catch(() => {})
  }
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const parts: Uint8Array[] = []
    let total = 0
    for (;;) {
      if (signal?.aborted) throw abortError()
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      total += value.length
    }
    if (signal?.aborted) throw abortError()
    await written
    const out = new Uint8Array(total)
    let at = 0
    for (const p of parts) {
      out.set(p, at)
      at += p.length
    }
    return out
  } finally {
    signal?.removeEventListener('abort', onAbort)
    reader.releaseLock()
  }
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

export async function decodePngRgba(bytes: ArrayBuffer | Uint8Array, signal?: AbortSignal): Promise<DecodedPng> {
  if (signal?.aborted) throw abortError()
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
  const raw = await inflateZlib(joined, signal)
  if (signal?.aborted) throw abortError()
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

/**
 * Encode 8-bit RGBA pixels as a valid PNG using uncompressed zlib stored blocks.
 * Runs synchronously in pure TypeScript with zero canvas or GPU surface allocations.
 */
export function encodePngRgba(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): ArrayBuffer {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    throw new Error('Bad RGBA buffer for PNG encoding')
  }
  const stride = width * 4
  const rawLen = (stride + 1) * height
  const maxBlock = 65535
  const blockCount = Math.ceil(rawLen / maxBlock)
  // zlib header (2) + stored block headers (5 each) + raw scanlines + Adler-32 (4)
  const idatLen = 2 + blockCount * 5 + rawLen + 4
  // signature (8) + IHDR (25) + IDAT (12 + idatLen) + IEND (12)
  const out = new Uint8Array(8 + 25 + 12 + idatLen + 12)
  let o = 0

  for (let i = 0; i < 8; i++) out[o++] = SIGNATURE[i]

  // IHDR chunk (13-byte body)
  writeU32(out, o, 13); o += 4
  const ihdrStart = o
  out[o++] = 0x49; out[o++] = 0x48; out[o++] = 0x44; out[o++] = 0x52 // 'IHDR'
  writeU32(out, o, width); o += 4
  writeU32(out, o, height); o += 4
  out[o++] = 8 // bit depth
  out[o++] = 6 // color type: RGBA
  out[o++] = 0 // compression
  out[o++] = 0 // filter
  out[o++] = 0 // interlace
  writeU32(out, o, crc32(out, ihdrStart, 17)); o += 4

  // IDAT chunk
  writeU32(out, o, idatLen); o += 4
  const idatStart = o
  out[o++] = 0x49; out[o++] = 0x44; out[o++] = 0x41; out[o++] = 0x54 // 'IDAT'
  // zlib header: CMF=0x78 (deflate, 32K window), FLG=0x01 (no dict, FCHECK valid)
  out[o++] = 0x78
  out[o++] = 0x01

  // Stream filter-0 scanlines directly into stored deflate blocks while updating Adler-32.
  let s1 = 1
  let s2 = 0
  let rawPos = 0
  let row = 0
  let col = -1 // -1 means the leading filter byte (0) for the current scanline

  while (rawPos < rawLen) {
    const chunk = Math.min(maxBlock, rawLen - rawPos)
    const isFinal = rawPos + chunk === rawLen ? 1 : 0
    out[o++] = isFinal
    out[o++] = chunk & 0xff
    out[o++] = (chunk >>> 8) & 0xff
    const nlen = (~chunk) & 0xffff
    out[o++] = nlen & 0xff
    out[o++] = (nlen >>> 8) & 0xff

    let rem = chunk
    while (rem > 0) {
      if (col === -1) {
        out[o++] = 0
        s2 = (s2 + s1) % 65521
        col = 0
        rem--
        continue
      }
      const take = Math.min(rem, stride - col)
      const srcBase = row * stride + col
      for (let i = 0; i < take; i++) {
        const byte = rgba[srcBase + i]
        out[o++] = byte
        s1 += byte
        if (s1 >= 65521) s1 -= 65521
        s2 += s1
        if (s2 >= 65521) s2 -= 65521
      }
      col += take
      rem -= take
      if (col === stride) {
        row++
        col = -1
      }
    }
    rawPos += chunk
  }

  writeU32(out, o, ((s2 << 16) | s1) >>> 0); o += 4
  writeU32(out, o, crc32(out, idatStart, 4 + idatLen)); o += 4

  // IEND chunk
  writeU32(out, o, 0); o += 4
  const iendStart = o
  out[o++] = 0x49; out[o++] = 0x45; out[o++] = 0x4e; out[o++] = 0x44 // 'IEND'
  writeU32(out, o, crc32(out, iendStart, 4))

  return out.buffer
}
