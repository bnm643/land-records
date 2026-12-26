/** Double-buffered raster slots so radar and GOES can load the next frame off-screen. */

export type RasterSlot = 'a' | 'b'

export const RADAR_FRAME_READY_CEILING_MS = 3000

export function rasterSlotSourceId(layerId: string, slot: RasterSlot): string {
  return slot === 'a' ? `src-${layerId}` : `src-${layerId}-b`
}

export function rasterSlotLayerId(layerId: string, slot: RasterSlot): string {
  return slot === 'a' ? `${layerId}--raster` : `${layerId}--raster-b`
}

export function otherRasterSlot(slot: RasterSlot): RasterSlot {
  return slot === 'a' ? 'b' : 'a'
}

export function isWeatherRasterPaintId(paintId: string): boolean {
  return paintId.endsWith('--raster') || paintId.endsWith('--raster-b')
}

/** Opacity pair for the two slots. Hidden slot stays at 0 so MapLibre still loads its tiles. */
export function rasterSlotOpacities(visible: RasterSlot, target: number): { a: number; b: number } {
  const opacity = Number.isFinite(target) ? Math.max(0, target) : 0
  return visible === 'a' ? { a: opacity, b: 0 } : { a: 0, b: opacity }
}

export class RasterDoubleBuffer {
  visible: RasterSlot = 'a'
  /** Frame key currently shown, if any. */
  shown: string | null = null
  /** Frame key loaded into the hidden slot, if it finished. */
  hiddenReady: string | null = null

  hidden(): RasterSlot {
    return otherRasterSlot(this.visible)
  }

  /** True when the hidden slot already holds `frameKey` and a swap can be instant. */
  canSwapTo(frameKey: string): boolean {
    return this.hiddenReady === frameKey
  }

  markHiddenReady(frameKey: string): void {
    this.hiddenReady = frameKey
  }

  /** Flip which slot is on screen. The previous visible frame becomes the hidden stand-in. */
  swapTo(frameKey: string): RasterSlot {
    this.visible = this.hidden()
    this.shown = frameKey
    this.hiddenReady = null
    return this.visible
  }

  /** First paint: keep the current visible slot and record the frame. */
  showOnVisible(frameKey: string): RasterSlot {
    this.shown = frameKey
    this.hiddenReady = null
    return this.visible
  }

  reset(): void {
    this.visible = 'a'
    this.shown = null
    this.hiddenReady = null
  }
}

export function frameCacheKey(frameId: string | null | undefined, live: boolean, bucket: number): string {
  if (!live && frameId && frameId !== 'live' && /^\d{12}$/.test(frameId)) return `frame:${frameId}`
  return `t:${Math.floor(bucket)}`
}
