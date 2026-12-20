/** Basin / water-area picker sits under Water, and only while water layers
 * or the Water & Curtailment preset are in use. The focused viewport state
 * decides whether that state publishes administrative areas.
 */

export function isWaterLayerId(layerId: string): boolean {
  return layerId.endsWith('-pou')
    || layerId.endsWith('-pods')
    || layerId.endsWith('-wells')
    || layerId.endsWith('-basins')
    || layerId.endsWith('-districts')
    || layerId.endsWith('-areas')
    || layerId.endsWith('-springs')
    || layerId === 'nhd-streams'
    || layerId === 'nhd-waterbodies'
    || layerId === 'nhd-canals'
    || layerId === 'usgs-gauges'
    || layerId === 'water-disputes'
    || layerId === 'water-curtailment'
}

export function waterLayersActive(currentlyOn: readonly string[]): boolean {
  return currentlyOn.some(isWaterLayerId)
}

/** Show the basin picker when a water layer is on or the water preset is active. */
export function basinPickerVisible(
  currentlyOn: readonly string[],
  waterPresetActive: boolean,
  hasAreas: boolean,
): boolean {
  if (!hasAreas) return false
  return waterPresetActive || waterLayersActive(currentlyOn)
}
