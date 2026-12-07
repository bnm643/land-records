/** Checkbox state on first paint. A share hash that lists layers wins over the registry default. */
export function layerChecked(
  defaultOn: boolean,
  shareLayers: readonly string[] | undefined,
  layerId: string,
): boolean {
  if (shareLayers) return shareLayers.includes(layerId)
  return defaultOn
}
