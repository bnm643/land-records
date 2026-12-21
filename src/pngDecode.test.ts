import { deflateSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { decodePngRgba, encodePngRgba } from './pngDecode'
import { TILE_SIZE, browserDeps, decodeTerrarium, terrariumElevation } from './terrariumDerivatives'

const SIG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function crc32(buf: Uint8Array): number {
  let c = ~0
  for (const byte of buf) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, body.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(body, 8)
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)))
  return out
}

function ihdr(w: number, h: number, bitDepth: number, colorType: number, interlace = 0): Uint8Array {
  const b = new Uint8Array(13)
  const v = new DataView(b.buffer)
  v.setUint32(0, w)
  v.setUint32(4, h)
  b[8] = bitDepth
  b[9] = colorType
  b[12] = interlace
  return chunk('IHDR', b)
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  return pb <= pc ? b : c
}

/** Independent forward filter, used to build real PNGs for each filter type. */
function filterRows(pixels: Uint8Array, w: number, h: number, bpp: number, filterFor: (y: number) => number): Uint8Array {
  const stride = w * bpp
  const out = new Uint8Array((stride + 1) * h)
  for (let y = 0; y < h; y++) {
    const f = filterFor(y)
    out[y * (stride + 1)] = f
    for (let i = 0; i < stride; i++) {
      const x = pixels[y * stride + i]
      const a = i >= bpp ? pixels[y * stride + i - bpp] : 0
      const b = y > 0 ? pixels[(y - 1) * stride + i] : 0
      const c = y > 0 && i >= bpp ? pixels[(y - 1) * stride + i - bpp] : 0
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c)
      out[y * (stride + 1) + 1 + i] = (x - pred) & 0xff
    }
  }
  return out
}

function makePng(pixels: Uint8Array, w: number, h: number, colorType: 2 | 6, filterFor: (y: number) => number, idatParts = 1): Uint8Array {
  const z = deflateSync(filterRows(pixels, w, h, colorType === 6 ? 4 : 3, filterFor))
  const size = Math.ceil(z.length / idatParts)
  const idats: Uint8Array[] = []
  for (let i = 0; i < z.length; i += size) idats.push(chunk('IDAT', z.subarray(i, i + size)))
  return concat([SIG, ihdr(w, h, 8, colorType), ...idats, chunk('IEND', new Uint8Array(0))])
}

function noise(n: number, seed = 7): Uint8Array {
  const out = new Uint8Array(n)
  let s = seed
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    out[i] = (s >> 8) & 0xff
  }
  return out
}

const W = 13
const H = 9
const NAMES = ['None', 'Sub', 'Up', 'Average', 'Paeth']

function rgbaFromRgb(rgb: Uint8Array): Uint8Array {
  const out = new Uint8Array((rgb.length / 3) * 4)
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) out.set([rgb[i], rgb[i + 1], rgb[i + 2], 255], j)
  return out
}

describe('decodePngRgba', () => {
  for (const [f, name] of NAMES.entries()) {
    it('decodes 8-bit RGB with the ' + name + ' filter', async () => {
      const rgb = noise(W * H * 3, f + 1)
      const out = await decodePngRgba(makePng(rgb, W, H, 2, () => f))
      expect(out.width).toBe(W)
      expect(out.height).toBe(H)
      expect(Array.from(out.data)).toEqual(Array.from(rgbaFromRgb(rgb)))
    })
    it('decodes 8-bit RGBA with the ' + name + ' filter', async () => {
      const rgba = noise(W * H * 4, f + 11)
      const out = await decodePngRgba(makePng(rgba, W, H, 6, () => f))
      expect(Array.from(out.data)).toEqual(Array.from(rgba))
    })
  }

  it('handles a different filter on every scanline', async () => {
    const rgb = noise(W * H * 3, 99)
    const out = await decodePngRgba(makePng(rgb, W, H, 2, y => y % 5))
    expect(Array.from(out.data)).toEqual(Array.from(rgbaFromRgb(rgb)))
  })

  it('joins multiple IDAT chunks', async () => {
    const rgb = noise(W * H * 3, 5)
    const png = makePng(rgb, W, H, 2, y => (y % 4) + 1, 6)
    let idats = 0
    for (let o = 8; o < png.length; ) {
      const len = new DataView(png.buffer, png.byteOffset).getUint32(o)
      if (String.fromCharCode(...png.subarray(o + 4, o + 8)) === 'IDAT') idats++
      o += 12 + len
    }
    expect(idats).toBeGreaterThan(1)
    const out = await decodePngRgba(png)
    expect(Array.from(out.data)).toEqual(Array.from(rgbaFromRgb(rgb)))
  })

  it('accepts an ArrayBuffer and a Uint8Array view with an offset', async () => {
    const rgb = noise(4 * 4 * 3, 3)
    const png = makePng(rgb, 4, 4, 2, () => 4)
    const ab = png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer
    expect(Array.from((await decodePngRgba(ab)).data)).toEqual(Array.from(rgbaFromRgb(rgb)))
    const padded = concat([Uint8Array.of(1, 2, 3), png]).subarray(3)
    expect(Array.from((await decodePngRgba(padded)).data)).toEqual(Array.from(rgbaFromRgb(rgb)))
  })

  it('rejects bad input', async () => {
    const good = makePng(noise(4 * 4 * 3), 4, 4, 2, () => 0)
    const badSig = good.slice()
    badSig[1] = 0x51
    await expect(decodePngRgba(badSig)).rejects.toThrow(/signature/)
    await expect(decodePngRgba(new Uint8Array(0))).rejects.toThrow(/signature/)
    await expect(decodePngRgba(new TextEncoder().encode('GIF89a not a png at all'))).rejects.toThrow(/signature/)
    await expect(decodePngRgba(good.subarray(0, 30))).rejects.toThrow()
    const noIdat = concat([SIG, ihdr(4, 4, 8, 2), chunk('IEND', new Uint8Array(0))])
    await expect(decodePngRgba(noIdat)).rejects.toThrow(/image data/)
    const garbage = concat([SIG, ihdr(4, 4, 8, 2), chunk('IDAT', Uint8Array.of(1, 2, 3, 4, 5)), chunk('IEND', new Uint8Array(0))])
    await expect(decodePngRgba(garbage)).rejects.toThrow()
    const short = concat([SIG, ihdr(4, 4, 8, 2), chunk('IDAT', deflateSync(new Uint8Array(10))), chunk('IEND', new Uint8Array(0))])
    await expect(decodePngRgba(short)).rejects.toThrow(/too short/)
    const badFilter = concat([SIG, ihdr(1, 1, 8, 2), chunk('IDAT', deflateSync(Uint8Array.of(9, 0, 0, 0))), chunk('IEND', new Uint8Array(0))])
    await expect(decodePngRgba(badFilter)).rejects.toThrow(/filter/)
  })

  it('rejects interlaced, non-8-bit, and unsupported color types', async () => {
    const idat = chunk('IDAT', deflateSync(new Uint8Array(64)))
    const end = chunk('IEND', new Uint8Array(0))
    await expect(decodePngRgba(concat([SIG, ihdr(4, 4, 8, 2, 1), idat, end]))).rejects.toThrow(/nterlaced/)
    await expect(decodePngRgba(concat([SIG, ihdr(4, 4, 16, 2), idat, end]))).rejects.toThrow(/bit depth/)
    await expect(decodePngRgba(concat([SIG, ihdr(4, 4, 1, 2), idat, end]))).rejects.toThrow(/bit depth/)
    for (const ct of [0, 3, 4]) {
      await expect(decodePngRgba(concat([SIG, ihdr(4, 4, 8, ct), idat, end]))).rejects.toThrow(/color type/)
    }
  })
})

describe('Terrarium elevation straight from PNG bytes', () => {
  it('decodes elevations with no canvas and survives a canvas-farbling environment', async () => {
    const n = TILE_SIZE
    const rgb = new Uint8Array(n * n * 3)
    const expected = new Float32Array(n * n)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const elev = 1500.25 + x * 0.5 + y * 0.125
        const v = elev + 32768
        const r = Math.floor(v / 256)
        const g = Math.floor(v - r * 256)
        const b = Math.floor((v - Math.floor(v)) * 256)
        const i = (y * n + x) * 3
        rgb.set([r, g, b], i)
        expected[y * n + x] = terrariumElevation(r, g, b)
      }
    }
    const png = makePng(rgb, n, n, 2, y => y % 5)
    // Every canvas entry point throws or lies: the decoder must not use any of them.
    const canvasSpy = vi.fn(() => {
      throw new Error('canvas used')
    })
    vi.stubGlobal('createImageBitmap', canvasSpy)
    vi.stubGlobal('OffscreenCanvas', canvasSpy)
    vi.stubGlobal('document', { createElement: canvasSpy })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(png)))
    try {
      const px = await browserDeps().loadPixels('https://example.test/t.png', new AbortController().signal)
      expect(px).not.toBeNull()
      expect(px!.size).toBe(n)
      const dem = decodeTerrarium(px!.data, px!.size)
      expect(Array.from(dem)).toEqual(Array.from(expected))
      expect(dem[0]).toBeCloseTo(1500.25, 2)
      expect(canvasSpy).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('maps 403 and 404 to a missing tile and surfaces other HTTP errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
    expect(await browserDeps().loadPixels('u', new AbortController().signal)).toBeNull()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })))
    await expect(browserDeps().loadPixels('u', new AbortController().signal)).rejects.toThrow(/500/)
    vi.unstubAllGlobals()
  })
})

describe('encodePngRgba and abort cleanup', () => {
  it('round-trips a full 256x256 RGBA tile across multiple stored deflate blocks with zero canvas', async () => {
    const n = 256
    const rgba = new Uint8ClampedArray(n * n * 4)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4
        rgba[i] = x
        rgba[i + 1] = y
        rgba[i + 2] = (x + y) & 0xff
        rgba[i + 3] = (x ^ y) & 0xff
      }
    }
    const canvasSpy = vi.fn(() => { throw new Error('canvas used') })
    vi.stubGlobal('OffscreenCanvas', canvasSpy)
    vi.stubGlobal('document', { createElement: canvasSpy })
    try {
      const encoded = await browserDeps().encodePng(rgba, n)
      expect(encoded.byteLength).toBeGreaterThan(n * n * 4)
      expect(canvasSpy).not.toHaveBeenCalled()
      const decoded = await decodePngRgba(encoded)
      expect(decoded.width).toBe(n)
      expect(decoded.height).toBe(n)
      expect(decoded.data).toEqual(new Uint8Array(rgba))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('rejects decodePngRgba immediately when AbortSignal is already aborted', async () => {
    const ac = new AbortController()
    ac.abort()
    const buf = encodePngRgba(new Uint8Array([1, 2, 3, 255]), 1, 1)
    await expect(decodePngRgba(buf, ac.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })
})
