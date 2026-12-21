import { queryBounds } from './viewBounds'
import {
  MAP_MAX_PITCH,
  applyTerrain,
  defaultTerrainState,
  restoreTerrainAfterStyleChange,
  setTerrainEnabled,
  setTerrainExaggeration,
  syncTerrainControls,
  toggleTerrain,
  type TerrainState,
} from './terrain3d'
import {
  LABELS_PREF_KEY, labelsOn, mountLabelLayers, parseLabelsPref, raiseLabels, setLabelsVisible, syncLabelsButton, withLabelsChoice,
  type LabelsPref,
} from './referenceLabels'
import { mapControlHtml, bindMapStylePopover, imageryBadgeLabel, imageryBadgeText } from './mapControl'
import { CompassControl } from './compassControl'
import { PlaceControls, WEATHER_BUTTON_ID } from './mapPlaceControls'
import {
  RADAR_ALERTS_ID,
  RADAR_CLOUDS_ID,
  RADAR_WIND_ID,
  RadarPlayback,
  bindRadarScrubber,
  radarScrubberHtml,
  setRadarScrubberVisible,
} from './radarScrubber'
import { RADAR_AUTOPLAY_DEFAULT, type RadarFrame } from './radarTimeline'
import { bindMapExplore, classifyClickedLayer, startMapAnalytics, trackMapEvent } from './mapAnalytics'
import { MAX_STROKE_POINTS, shouldRunHover, suppressCanvasContextMenu } from './mapGestures'
import './style.css'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { Protocol } from 'pmtiles'
import type { FilterSpecification, Map as MlMap } from 'maplibre-gl'
import { activeStreamSitesUrl, fetchDailyYear, fetchInstantaneousCfs, parseActiveStreamSites } from './usgs'
import { parseEventLog, type ActivityEvent } from './events'
import {
  ACTIVITY_TYPES,
  WATER_NOTICE_TYPES,
  filterNotices,
  mergeWaterNotices,
  noticeLabel,
  parseNoticeCatalog,
  withFreshWater,
  type AreaNotice,
} from './activity'
import { formatQuantity, parseQuantities, quantityFor, type RightQuantity } from './rightQuantities'
import { pairPlaceRights, placeRightSummary, type PlaceRightFacts } from './pouRights'
import { fieldLabel, layerMatchesState, parseCatalog, stateById, type Catalog, type CatalogState } from './states'
import {
  focusedStateId,
  inheritLayerOn,
  layerMatchesViewport,
  parseStateQuery,
  parseStateShapes,
  sameStateSet,
  shareLayerOn,
  stateAtPoint,
  statesIntersectingViewport,
  type StateShape,
  type ViewBounds,
} from './viewportStates'
import {
  SMART_FEEDS_KEY,
  SMART_FEED_EMPTY_HINT,
  SMART_FEED_TOPICS,
  diffCheck,
  emptySmartFeeds,
  defaultTopics,
  emptyTopics,
  evaluateLocalHits,
  federalRegisterCountyUrl,
  geometryToFeature,
  newAreaId,
  parseFederalRegister,
  parseSmartFeeds,
  removeArea,
  saveSmartFeeds,
  smartFeedReady,
  smartFeedRss,
  smartFeedSpec,
  smartFeedStatusCopy,
  upsertArea,
  watchBounds,
  watchCenter,
  watchGeometryGeoJson,
  watchGeometryLabel,
  type FeedEvaluation,
  type FeedHit,
  type SmartFeedArea,
  type SmartFeedRadius,
  type SmartFeedStore,
  type SmartFeedTopicId,
  type WatchGeometry,
} from './smartFeeds'
import {
  SMART_FEED_CASING,
  SMART_FEED_FILL,
  SMART_FEED_FILL_ACTIVE,
  SMART_FEED_LINE,
  SMART_FEED_LINE_ACTIVE,
  closeRing,
  openRing,
  simplifyLngLat,
  smartFeedPinSvg,
  strokePixelLength,
  watchAreaLabel,
  type LngLat as SmartFeedLngLat,
} from './smartFeedDraw'
import { lookupWatchCounties } from './smartFeedCounties'
import { filterPermitsByCounties } from './smartFeeds'
import {
  boundaryAtPoint,
  boundaryFeatureCollection,
  boundaryModeLabel,
  boundarySourcesForStates,
  filterBoundaryChoices,
  parseBoundaryChoices,
  type BoundaryChoice,
  type BoundarySource,
  type BoundaryUnit,
} from './smartFeedBoundaries'
import { recordAgencyAttribution, stateAgencyLine } from './agencyAttribution'
import {
  STATE_BORDER_ATTRIBUTION,
  STATE_BORDER_CASING,
  STATE_BORDER_CASING_SELECTED,
  STATE_BORDER_LINE,
  STATE_BORDER_LINE_SELECTED,
  STATE_BORDER_SOURCE,
  STATE_BORDER_URL,
  selectedBorderFilter,
  stateBorderFilter,
  stateBorderLayers,
} from './stateBorders'
import { layerChecked } from './layerDefaults'
import { pmtilesArchiveUrl } from './tileBase'
import { basinPickerVisible } from './basinNav'
import {
  agencyPriorityQuery,
  formatPriorityDate,
  formatPriorityYear,
  hasPriority,
  lookupPriorityInHits,
  mergePriority,
  priorityFromAgencyPayload,
  priorityFromProps,
  rightsForPriority,
  type PriorityStamp,
} from './priorityDisplay'
import {
  TAX_LOTS_LAYER_ID,
  TAX_LOTS_MIN_ZOOM,
  parseTaxLot,
  taxLotCoverageNote,
  taxLotFromPayload,
  taxLotPointUrl,
  taxLotRecordFromProperties,
  taxLotRows,
  taxLotViewUrl,
  taxLotsToGeoJSON,
} from './taxLots'
import {
  isLiveViewportDataset,
  liveParcelsToGeoJSON,
  livePointsToGeoJSON,
  liveSourceById,
  liveViewUrl,
  loadLiveJson,
  padusLiveStates,
  padusToGeoJSON,
  padusViewUrl,
  stateFeedNote,
} from './liveLayers'
import { parseGroups, visibleGroups, type LayerGroupDef } from './layerGroups'
import { rememberSidebarGroup, sidebarGroupShouldOpen, snapshotSidebarGroups } from './sidebarGroups'
import { applyGroupCheck, formatGroupCount, groupActiveCount, groupHasMasterToggle } from './groupToggle'
import { GAUGE_LAYER_ID, gaugeCollection } from './streamGauges'
import {
  BLM_ROUTES_LAYER_ID,
  DROUGHT_GEOJSON,
  FIRE_LAYER_ID,
  MVUM_LAYER_ID,
  RANGE_LAYER_ID,
  SNOTEL_LAYER_ID,
  WETLANDS_LAYER_ID,
  blmIdentifyUrl,
  currentIncidentFeatures,
  currentIncidentQueryUrl,
  currentPerimeterFeatures,
  currentPerimeterQueryUrl,
  droughtCollection,
  droughtInView,
  fieldDetailRows,
  historicFireFeatures,
  historicFireQueryUrl,
  isFieldOverlayLayer,
  isFieldViewportDataset,
  mvumIdentifyUrl,
  parseBlmIdentify,
  parseMvumIdentify,
  parseRangeIdentify,
  parseSnotelReadings,
  parseSnotelStations,
  parseWetlandsIdentify,
  rangeIdentifyUrl,
  snotelCollection,
  snotelDataUrl,
  snotelInView,
  snotelStationsUrl,
  wetlandsIdentifyUrl,
  type IdentifyHit,
  type SnotelStation,
} from './fieldOverlays'
import {
  INFRA_POINT_LAYER_IDS,
  infraDetailRows,
  infraFeatures,
  infraOfficialHref,
  infraQueryUrl,
  isInfraLayer,
  isInfraPointLayer,
  isInfraViewportDataset,
} from './infraLayers'
import {
  isNationalOverlayDataset,
  isNationalOverlayLayer,
  nationalDetailRows,
  nationalFeatures,
  nationalOfficialHref,
  nationalQueryUrls,
} from './nationalOverlays'
import {
  ECHO_LAYER_ID,
  echoStatus,
  epaDetailRows,
  epaFeatures,
  epaOfficialHref,
  epaQueryUrls,
  isEpaOverlayDataset,
  isEpaOverlayLayer,
} from './epaOverlays'
import {
  MINING_CLAIMS_LAYER_ID,
  expandMiningClaimSpotFeatures,
  isNaturalResourceLayer,
  isNaturalResourceViewportDataset,
  miningClaimGridHeading,
  miningClaimsFromProperties,
  naturalResourceDetailRows,
  naturalResourceFeatures,
  naturalResourceOfficialHref,
  naturalResourceQueryUrl,
} from './naturalResourceLayers'
import {
  isProMapLayer,
  isProMapViewportDataset,
  proMapDetailRows,
  proMapFeatures,
  proMapOfficialHref,
  proMapQueryUrl,
} from './proMapLayers'
import {
  isWave2Layer,
  isWave2ViewportDataset,
  wave2DetailRows,
  wave2Features,
  wave2OfficialHref,
  wave2QueryUrl,
} from './wave2MapLayers'
import {
  TRUST_LEASE_CSV_PATH,
  isTrustLeaseLayer,
  trustLeaseDetailRows,
  trustLeaseOfficialHref,
} from './trustLeases'
import {
  isNortheastLayer,
  isNortheastViewportDataset,
  northeastDetailRows,
  northeastFeatures,
  northeastQueryUrl,
} from './northeastLayers'
import {
  ZONING_LAYER_ID,
  ZONING_NO_DISTRICT,
  feedAtPoint,
  feedsInView,
  isZoningLayer,
  parseZoningHit,
  zoningDetailRows,
  zoningFallback,
  zoningFeatures,
  zoningPointUrl,
  zoningViewUrl,
} from './zoningLayers'
import { polygonContains, showsWd34Accounting } from './wd34Click'
import { CURRENT_IMAGERY_TILES, parseWaybackConfig, waybackTileUrl, waybackYears } from './wayback'
import { PLACES } from './places'
import { addressKindLabel, geocodeDetailed, looksLikeAddress, type AddressHit } from './addressSearch'
import { CANAL_HIT_PX, LINE_HIT_PX, closestLocated, chooseHit, collectActivePointLayerIds, hitBeforeCanal, isCanalLayer, isPointLayer, paintStack, pointHitBox, stackRank } from './map/hitPriority'
import { isLandSource, landRecordRows } from './landRecords'
import {
  COVERAGE_HATCH_ID,
  COVERAGE_HATCH_IMAGE,
  COVERAGE_LINE_ID,
  COVERAGE_SOURCE_ID,
  COVERAGE_TINT_ID,
  coverageFiltersForStates,
  coverageVisibleForStates,
  coverageDetailRows,
  indexCoverage,
  isCountyCoverageLayer,
  parcelGapNote,
  parcelOverCounty,
  withCountyCoverageBeforeParcels,
  type CoverageCounty,
} from './countyCoverage'
import { aboutDocument, fillAbout, type AboutDisputeSource } from './aboutPage'
import { ownerMatches } from './ownerName'
import { OWNER_SEARCH_CAP, searchOwnersStatewide, type OwnerSearchHit } from './statewideOwnerSearch'
import {
  areaKeyOfRight,
  basinOfRight,
  diversionRowLabel,
  geometryAnchor,
  markDiversion,
  linkCollection,
  nearestDiversions,
  omitDiversionLines,
  parseLinkIndex,
  placeChoices,
  placesForRights,
  writeLinkNote,
  podIndexFromSearch,
  podsForRights,
  pouFeatureGid,
  pouMatchFilter,
  pouSelectionFilter,
  pouSiblingLandLabel,
  rightsOnPlace,
  type LinkFeatureCollection,
  type LngLat,
  type PodLink,
  type PouLink,
} from './pouPodLinks'
import { officialRecordUrl } from './recordLink'
import {
  DISPUTE_LAYER_ID,
  appendDisputeChips,
  disputeChips,
  disputeRights,
  disputesForRights,
  parseDisputeIndex,
  protestWindowFromNotice,
  protestWindowsForRights,
  type DisputeRecord,
} from './disputes'
import {
  CURTAILMENT_HATCH_IMAGE,
  CURTAILMENT_LAYER_ID,
  appendCurtailmentChips,
  combinedCurtailmentCollection,
  curtailmentChips,
  curtailmentDetailRows,
  curtailmentHatchImage,
  curtailmentsForInspect,
  inspectFromFeature,
  kindLabel,
  loadCurtailmentCatalog,
  recordFromProperties,
  recordsFromProperties,
  statusLabel,
  type CurtailmentRecord,
} from './curtailment'
import { overlappingPous, pouFeatureArea, smallestPouRecord } from './pouPick'
import { parseShare, serializeShare, type BasemapId, type ShareState } from './share'
import {
  addLayerToKey,
  applyPresetToKey,
  catalogFromVisibleLayers,
  emptyLayerCatalog,
  keyStartsOpen,
  layerInKey,
  layerIsVisible,
  removeLayerFromKey,
  resetLayerCatalog,
  setKeyLayerVisible,
  toggleCatalogLayer,
  toggleGroupInKey,
  visibleLayerIds as catalogVisibleIds,
  type LayerCatalogState,
} from './layerCatalog'
import { syncPlssCatalogButton } from './plssControls'
import { apiButtonHtml, apiModalHtml, bindApiModal, isApiHash, type ApiModalBinding } from './apiModal'
import { parseWaterRight } from './wrLinks'
import { placeSourceMessage, wellIds } from './coPlace'
import { spotRows, featuresAt, fillSpotReport, formatSpot, spotCamera, spotHitBox, SPOT_LOOKUP_STATUS, type SpotFeature } from './spotReport'
import { fillClickedFeatureCards } from './clickedFeatures'
import { clickTarget } from './clickRoute'
import {
  WATER_TRACE_ARROW_IMAGE,
  WATER_TRACE_ARROW_LAYER,
  WATER_TRACE_CANAL_LAYER,
  WATER_TRACE_SOURCE,
  assembleWaterTrace,
  canalsFromFeatures,
  emptyTraceCollection,
  isWaterTraceLayer,
  traceBounds,
  traceMapCollection,
  type TraceCanal,
  type TraceDiversion,
  type TraceLngLat,
  type TracePlace,
  type WaterTraceChain,
  type WaterTraceKind,
} from './waterTrace'
import { visiblePolygonStack, type StackHit } from './clickStack'
import {
  easementFeaturesAt,
  easementPointUrl,
  fireFeaturesAt,
  firePointUrl,
  grazingFeaturesAt,
  grazingPointUrl,
  hiddenAlsoHits,
  padusFeaturesAt,
  padusPointUrl,
  parcelFeatureAt,
  parcelPointUrl,
  pouFeaturesAt,
  pouPointUrl,
} from './alsoAtSpot'
import { fillAlsoAtSpot, fillClickedCardsWithKeys, fillFeatureKey, fillLayersAtSpot, fillMiningClaimPicker, fillOverlapStack } from './whatsHerePanel'
import {
  HARDINESS_DISCLAIMER,
  HARDINESS_LAYER_ID,
  hardinessCopy,
} from './hardiness'
import { wildlifeAtPoint } from './wildlifeHabitat'
import {
  PLSS_FONT,
  PLSS_GLYPHS,
  plssLevelsToLoad,
  plssPointLabel,
  plssPointUrl,
  plssQueryUrl,
  plssToGeoJSON,
} from './plss'
import { mountPlssControls, readPlssToggles, syncPlssHints } from './plssControls'
import { OPENET_BUTTON, openEtMessage, outerRing, positiveAcres, type OpenEtResult } from './openet'
import { createWaterUseButton } from './openetPanel'
import {
  canalDetailRows,
  canalOffsetDegrees,
  canalQueryUrl,
  canalStructureFeatures,
  canalsFromEsri,
  nearestCanal,
} from './canals'
import { streamDetailRows } from './streamClass'
import { waterbodyDetailRows } from './waterbodyFacts'
import {
  SPRING_LAYER_ID,
  springDetailRows,
  springQueryUrl,
  springsFromEsri,
} from './springs'
import {
  accessDetailRows,
  accessFeatureId,
  featuresFromEsri,
  huntGeoJsonPromoteId,
  isAccessSource,
  outlineOffsetDegrees,
  pointQueryUrl,
  polygonsInView,
  recordFromPayload,
  safeHttpsUrl,
  viewQueryUrl,
} from './huntAccess'
import {
  featuresFromWildlifePayload,
  isWildlifeAccessDataset,
  isWildlifeAccessLayer,
  isWildlifeAccessSource,
  recordsFromWildlifePayload,
  serviceIdForQueryUrl,
  wildlifeAccessDetailRows,
  wildlifeAccessInView,
  wildlifeOffsetDegrees,
  wildlifePointQueryUrls,
  wildlifeViewQueryUrls,
} from './wildlifeAccess'
import {
  esriExceeded,
  esriFailed,
  femaIdentifyUrl,
  hydroQueryUrl,
  hydroTileFeatures,
  hydroTileQueryUrl,
  hucByCodeUrl,
  hucQueryUrl,
  nearestHydro,
  parseFloodZones,
  fetchSoilUnit,
  soilFeatureProperties,
} from './serviceLayers'
import {
  WATER_TILE_BUDGET,
  WATER_TILE_BUFFER,
  WATER_TILE_DEGREES,
  TILE_SPLIT_DEPTH,
  TileMemory,
  featureIdentity,
  featureSignature,
  fetchMinZoom,
  isPersistedWaterLayer,
  quadrants,
  shouldPaint,
  tileDepth,
  waterRefreshPlan,
  type GridTile,
} from './viewportPersist'
import {
  CONTOUR_INTERVALS,
  DEFAULT_CONTOUR_INTERVAL,
  aspectLine,
  contourTiles,
  elevationLine,
  fetchAspectDegrees,
  fetchElevationFeet,
  handleMapError,
  type ContourIntervalId,
} from './elevation'
import { registerTerrariumProtocols } from './terrariumDerivatives'
import { abortRadarTiles, radarLoader, registerRadarProtocol, resetRadarBreaker } from './radarTiles'
import { abortGoesTiles, goesLoader, goesPlaneTileUrl, registerGoesProtocol } from './goesTiles'
import { RADAR_COVERAGE, RADAR_PLANE_LAYER_ID, RADAR_RASTER_LAYER_ID, RadarPlane3dLayer, enumeratePlaneTiles, radarPlaneMode } from './radarPlane3d'
import {
  RADAR_FRAME_READY_CEILING_MS,
  RadarSwapSession,
  RasterDoubleBuffer,
  frameCacheKey,
  isWeatherRasterPaintId,
  rasterSlotLayerId,
  rasterSlotOpacities,
  rasterSlotSourceId,
  type RasterSlot,
} from './radarDoubleBuffer'
import { RADAR_PREFETCH_CONCURRENCY, runPrefetchPool } from './radarPrefetch'
import {
  ALERTS_LAYER_ID,
  GOES_CLOUDS_LAYER_ID,
  GOES_MAXZOOM,
  GOES_OPACITY,
  RADAR_LAYER_ID,
  RADAR_MAXZOOM,
  SNOW_DEPTH_LAYER_ID,
  SNOW_SWE_LAYER_ID,
  WEATHER_DEBOUNCE_MS,
  WEATHER_LAYER_IDS,
  WEATHER_REFRESH_MS,
  WEATHER_TIMEOUT_MS,
  WIND_BANDS,
  WIND_LAYER_ID,
  WIND_MIN_ZOOM,
  alertCollection,
  alertDetailUrl,
  alertQueryUrl,
  alertRows,
  alertSummaryLine,
  alertsInView,
  alertTitle,
  fetchAlertDetail,
  fetchCurrentWeather,
  fetchSnowSample,
  isWeatherLayer,
  isWeatherViewportDataset,
  goesTileUrl,
  radarBucket,
  radarTileUrl,
  snowDepthLine,
  snowDepthTiles,
  snowSweLine,
  snowSweTiles,
  uniqueAlerts,
  weatherLine,
  windArrowImage,
  windCollection,
  windGridPoints,
  windIconName,
  windQueryUrl,
  type AlertProps,
} from './weather'
import {
  PRECIP_LAYER_ID,
  SNOWFALL_LAYER_ID,
  fetchPrecipNormal,
  fetchSnowfallAt,
  fetchSnowfallView,
  isClimateViewportDataset,
  precipLine,
} from './climateNormals'
import {
  WEATHER_POPOVER_TOGGLES,
  bindWeatherPopover,
  weatherPopoverHtml,
} from './weatherPopover'
import {
  LIDAR_BUTTON,
  LIDAR_DOWNLOADS_HEADING,
  LIDAR_LOOKUP_STATUS,
  LIDAR_OVERLAY_ATTRIBUTION,
  LIDAR_OVERLAY_LAYER,
  LIDAR_OVERLAY_NOTE,
  LIDAR_OVERLAY_FADE_MS,
  LIDAR_OVERLAY_SOURCE,
  lidarOverlaySourceSpec,
  defaultLidarOverlayState,
  fetchLidarProducts,
  lidarOverlayPaintOpacity,
  lidarOverlaySetActive,
  lidarOverlaySetOpacity,
  lidarOverlaySetStyle,
  lidarProductStatus,
  lidarSummaryLine,
  type LidarOverlayState,
  type LidarProduct,
} from './lidar'
import { layerMenuTitle, mapLegendSections, sidebarNote, type LegendSwatch } from './mapLegend'
import { formatLatLon, parseLatLon } from './coordSearch'
import { offlineDrawerHtml } from './offlinePanel'
import { closeOfflineDrawer, wireOfflineUi } from './offlineUi'
import { isAppOffline, OFFLINE_LAYER_NOTE, OFFLINE_OPENET_NOTE, OFFLINE_SPOT_NOTE, registerServiceWorker } from './pwa'
import {
  LOCATE_FINDING,
  LOCATE_UNSUPPORTED,
  bindLocateStatus,
  locateErrorMessage,
  locateStatusHtml,
  type LocateStatusHandle,
} from './locateStatus'
import { dossierFromSpotRows, formatDossierSummary, type DossierFacts } from './dossierSummary'
import { activeCutoffs, earliestCutoff, highlightJuniorPaint, juniorToCutoffYear } from './priorityCutoff'
import {
  activePresetId,
  applyPresetLayers,
  presetLayerIds,
  presetsForViewport,
  type ViewPresetId,
} from './viewPresets'
import { MANAGER_OVERLAY_DEFAULT_PERCENT, basemapAfterPreset, overlayFromShare } from './basemapSync'
import { filterLayersForViewport, layerFitsViewportRegion } from './mapRegion'
import {
  POLYGON_HOVER_FILL,
  POLYGON_HOVER_FILL_FALLBACK,
  POLYGON_HOVER_FILL_OPACITY,
  POLYGON_HOVER_LINE,
  POLYGON_HOVER_LINE_COLOR,
  POLYGON_HOVER_LINE_WIDTH,
  POLYGON_HOVER_SOURCE,
  POLYGON_HOVER_VT_FILL,
  POLYGON_HOVER_VT_LINE,
  clearHoverState,
  vectorHoverAction,
  vectorHoverLayerFilter,
  emptyHoverCollection,
  hoverCollection,
  hoverStateAfterMove,
  isHoverableFillLayer,
  isAdministrativeBasinLayer,
  isRegionalBoundaryLayer,
  pickHoverPolygon,
  type HoverState,
} from './polygonHover'
import {
  activePolygonStack,
  defaultPolygonStack,
  formatPolygonHoverReadout,
  isPolygonStackLayer,
  layerStackKind,
  linePaintIdsAbovePolygons,
  orderKeyLayerIds,
  polygonPaintMoveOrder,
  polygonStackRank,
  promotePolygonLayer,
  restoreSpotlightPaint,
  showsFrontForSection,
  snapshotSpotlightPaint,
  spotlightPaintFor,
  topPolygonLayerId,
  uniquePolygonLayerIds,
  type SpotlightSnapshot,
} from './polygonStack'
import { parcelOwnershipPaint } from './ownershipColor'
import { clampPercent, defaultOpacityPercent, paintOpacity } from './overlayOpacity'
import {
  parseCatalog as parseChangeCatalog,
  type ChangeCatalog,
} from './areaFeed'
import {
  affectNote,
  hucFeatures,
  hucPolygon,
  hucTitle,
  relateWatershed,
  relationSentence,
  walkDownstream,
  type HucRecord,
} from './watershed'
import {
  STAR_KEY,
  WATCH_KEY,
  emptyWatch,
  isStarred,
  loadStarred,
  saveWatch,
  toggleStar,
  type WatchItem,
  type WatchStore,
} from './browserWatch'
import { PIN_KEY } from './pinPlace'
import {
  TEMP_CLICK_PIN_SAVED,
  clearTempClickPin,
  defaultTempPinTitle,
  markTempClickPinSaved,
  placeTempClickPin,
  tempClickPinElement,
  type TempClickPin,
} from './tempClickPin'
import { syncWaypointMarkers } from './waypointMarkers'
import { renderWaypointList, waypointsDrawerHtml } from './waypointPanel'
import {
  isFieldToolsDockOpen,
  setFieldToolsDockOpen,
  syncFieldToolsBadge,
} from './fieldToolsDock'
import { waypointPinSvg } from './waypointIcons'
import { setupFieldImports, type FieldImportController } from './fieldImportMap'
import {
  WAYPOINT_CATEGORIES,
  WAYPOINTS_KEY,
  appleMapsUrl,
  categoryDef,
  createWaypoint,
  deleteWaypoint,
  emptyWaypointState,
  filteredWaypoints,
  formatCoords,
  formatTimestamp,
  googleMapsUrl,
  importSummary,
  importWaypoints,
  insertWaypoint,
  isCategory,
  loadWaypointState,
  mergeImported,
  nextWaypointTitle,
  normalizeColor,
  saveWaypointState,
  updateWaypoint,
  visibleWaypoints,
  waypointsToGeoJSON,
  waypointsToGpx,
  withCategoryFilter,
  withShowPins,
  type WaypointState,
} from './waypoints'
import { boundsOf, diversionStatus } from './rightFocus'
import {
  TRANSFER_EMPTY,
  TRANSFER_UNAVAILABLE,
  amountLine,
  collectTransfers,
  formatCalendarDate,
  localToday,
  protestOpen,
  transfersNear,
  type NearbyTransfer,
} from './transfersNearby'

interface LayerStyle {
  type: 'circle' | 'fill' | 'line' | 'symbol'
  minzoom?: number
  maxzoom?: number
  layout?: Record<string, unknown>
  filter?: FilterSpecification
  paint: Record<string, unknown>
}
interface RegistryLayer {
  id: string
  title: string
  state: string
  kind: 'vector' | 'geojson' | 'table' | 'live' | 'service'
  service?: {
    mode?: 'raster' | 'viewport'
    tiles?: string
    layer?: number
    minzoom?: number
    /** Highest tile zoom the source requests. MapLibre overzooms past it. */
    maxzoom?: number
    dataset?: string
    opacity?: number
    /** Draw this raster above the basemap and beneath every vector layer. */
    stack?: 'under'
  }
  panel?: string
  sourceUrl: string
  officialRecord: string
  license: string
  attribution: string
  disclaimer: string
  names: 'show' | 'hide'
  namesNote: string
  fetched: string | null
  downloaded?: string | null
  version?: string | null
  tilePath: string | null
  dataPath: string | null
  sourceLayer: string | null
  count: number | null
  bytes: number | null
  defaultOn: boolean
  ready?: boolean
  group?: string
  legend: LegendSwatch[]
  styles: LayerStyle[]
  placeLink?: 'right' | 'wdid' | 'none'
  /** Fetch the geometry only after the layer is turned on. */
  lazy?: boolean
}
interface Registry {
  name: string
  tagline: string
  disclaimer: string
  namePolicy: Array<{ state: string; names: string; terms: string }>
  groups?: LayerGroupDef[]
  layers: RegistryLayer[]
}
interface BasinRow {
  b?: number
  id?: string
  name?: string
  kind?: 'division' | 'district'
  div?: number
  bounds?: [[number, number], [number, number]]
  pods?: number
  pou?: number
  wells?: number
}
interface SearchHit { wr?: string; id?: string; sid?: string; o?: string; y?: number | null; pd?: string | null; lat: number; lon: number }
interface AcctFile { title: string; url: string; available: boolean; status?: number }
interface AcctDistrict {
  id: string
  name: string
  page: string
  files: AcctFile[]
  workbook: null | {
    url: string
    season: { start: string; end: string; days: number }
    latest: { date?: string; decreeDate?: string | null; percentFilled?: number | null; inflowCfs?: number | null } | null
    note: string
  }
  history: { year: number; path: string; sites: number; note: string; source: string }
}

const WAYBACK_CONFIG = 'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json'

maplibregl.setWorkerUrl(maplibreWorkerUrl)
maplibregl.setWorkerCount(2)
const protocol = new Protocol()
maplibregl.addProtocol('pmtiles', protocol.tile)
registerTerrariumProtocols(maplibregl)
registerRadarProtocol(maplibregl)
registerGoesProtocol(maplibregl)

const searchCache = new Map<string, Promise<SearchHit[]>>()
const ownerShardCache = new Map<string, Promise<OwnerSearchHit[]>>()
const EMPTY_LINKS: LinkFeatureCollection = { type: 'FeatureCollection', features: [] }
type LinkRows = Record<string, Array<{ lon: number; lat: number; o?: string; src?: string }>>
const podLinkCache = new Map<string, Promise<LinkRows>>()
const pouLinkCache = new Map<string, Promise<LinkRows>>()
let linkToken = 0
let linkRefresh: {
  token: number
  rights: string[]
  pod: PodLink
  list: HTMLElement
  status: HTMLElement
  note: HTMLElement | null
  mode: 'right' | 'wdid'
} | null = null
let registry: Registry
let map: MlMap
let paintOf = new Map<string, RegistryLayer>()
let hoveredPou: string | null = null
let lastPouPickPoint: { x: number; y: number } | null = null
let selectedPou: string | null = null
interface LandRef { source: string; sourceLayer: string; id: string | number }
interface AccessRef { source: string; id: string | number }
let hoveredLand: LandRef | null = null
let selectedLand: LandRef | null = null
let hoveredAccess: AccessRef | null = null
let landPopup: maplibregl.Popup | null = null
let zonePopupZone: string | null = null
let hardinessLoad: Promise<boolean> | null = null
let overLandPopup = false
let landPopupTimer = 0
let selection: { layer: string; key: string } | null = null
let basinRows: BasinRow[] = []
let catalog: Catalog = { labels: {}, states: [] }
let activeState: CatalogState | null = null
let viewportStateIds: string[] = []
let stateShapes: StateShape[] = []
let viewportScopeTimer = 0
let smartFeedStore: SmartFeedStore = emptySmartFeeds()
let smartFeedDraft: SmartFeedArea | null = null
let smartFeedHits: FeedHit[] = []
let smartFeedDraw: Array<[number, number]> = []
let smartFeedDrawing = false
let smartFeedDrawTool: 'freehand' | 'points' = 'freehand'
let smartFeedStroke: SmartFeedLngLat[] = []
let smartFeedStrokeActive = false
let smartFeedEditingId = ''
let smartFeedPin: { lat: number; lng: number } | null = null
let smartFeedPinMarker: maplibregl.Marker | null = null
let smartFeedBoundary: Extract<WatchGeometry, { kind: 'boundary' }> | null = null
let smartFeedBoundaryChoices: BoundaryChoice[] = []
let smartFeedBoundarySources: BoundarySource[] = []
let smartFeedBoundaryUnit: BoundaryUnit | '' = ''
let smartFeedBoundaryHover = ''
let smartFeedBoundaryLoad = 0
const smartFeedBoundaryCache = new Map<string, BoundaryChoice[]>()
let smartFeedEvalToken = 0
let smartFeedSelectedId = ''
const MANAGER_LAYER_ID = 'blm-sma'
/** Land managers draws as a translucent overlay on Satellite, Streets, or Topo map. */
let managerOverlay = false
let polygonHover: HoverState = clearHoverState()
/** Source + source-layer the dynamic vector-tile hover layers are currently attached to. */
let polygonHoverVector: { source: string; sourceLayer: string } | null = null
/** Top-first polygon registry ids. Index 0 draws above the other polygons. */
let polygonStack: string[] = []
let spotlightLayerIds: string[] = []
let spotlightSnapshots: SpotlightSnapshot[] = []
let polygonHoverReadout: HTMLElement | null = null
let layerCatalog: LayerCatalogState = emptyLayerCatalog()
let keyPanelOpen: boolean | null = null
let activityEvents: ActivityEvent[] = []
let disputeRecords: DisputeRecord[] = []
let disputeAboutSources: AboutDisputeSource[] = []
let disputeLoad: Promise<void> | null = null
let curtailmentRecords: CurtailmentRecord[] = []
let curtailmentLoad: Promise<void> | null = null
let lastDossier: DossierFacts | null = null
let searchActive = -1
const originalPaint = new Map<string, unknown>()
let curtailmentMount: Promise<boolean> | null = null
let activityNotices: AreaNotice[] = []
let selectedTransferId = ''
let activityExample = false
let activityType = ''
const quantityCache = new Map<string, Promise<Record<string, RightQuantity>>>()
let imageryYears: Array<{ year: number; releaseNum: number }> = []
let suppressHash = false
let apiModal: ApiModalBinding | null = null
let openSpot: { lat: number; lng: number } | null = null
let elevationToken = 0
let lidarToken = 0
let lidarOverlay: LidarOverlayState = defaultLidarOverlayState()
let lidarOverlayTilesKey = ''
let contourInterval: ContourIntervalId = DEFAULT_CONTOUR_INTERVAL
let waypointState: WaypointState = emptyWaypointState()
let selectedWaypointId: string | null = null
let dropPinArmed = false
let formWaypointId: string | null = null
let suppressMapClickUntil = 0
let touchDropTimer = 0
let touchDropPoint: { x: number; y: number; lat: number; lng: number } | null = null
let lastDrop = { at: 0, lat: 0, lng: 0 }
const waypointMarkers = new Map<string, maplibregl.Marker>()
let tempClickPin: TempClickPin | null = null
let tempClickMarker: maplibregl.Marker | null = null
let starStore: WatchStore = emptyWatch()
let changesCatalog: ChangeCatalog | null = null
let lastMapPoint: { lat: number; lng: number } | null = null
let locateWatch = 0
let locateMarker: maplibregl.Marker | null = null
let locateHasFix = false
let locateStatus: LocateStatusHandle | null = null
const viewportToken = new Map<string, number>()
const viewportAbort = new Map<string, AbortController>()

function nextViewportSignal(id: string, ms: number): AbortSignal {
  viewportAbort.get(id)?.abort()
  const controller = new AbortController()
  viewportAbort.set(id, controller)
  return AbortSignal.any([controller.signal, AbortSignal.timeout(ms)])
}
let resolveMap: () => void = () => {}
let mapReady: Promise<void> = Promise.resolve()
let mapLive = false
let fieldImports: FieldImportController | null = null
let coverageByCounty = new Map<string, CoverageCounty>()
const copyTimers = new WeakMap<HTMLButtonElement, number>()

function $(id: string): HTMLElement {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing #${id}`)
  return node
}

/**
 * The raw LiDAR footer belongs to the click card that opened it. Any later panel that swaps
 * #details-content (starred, linked rights, notices, imported waypoints, ...) hides it.
 */
function watchLidarFooterOwner() {
  const content = document.getElementById('details-content')
  const footer = document.getElementById('details-lidar-footer')
  if (!content || !footer || typeof MutationObserver === 'undefined') return
  new MutationObserver(() => {
    if (footer.hidden || lidarFooterToken === panelToken) return
    footer.replaceChildren()
    footer.hidden = true
    lidarFooterToken = -1
  }).observe(content, { childList: true })
}

function tileUrl(path: string): string {
  return pmtilesArchiveUrl(path, (import.meta.env as Record<string, string | undefined>).VITE_TILE_BASE)
}

function statePrefix(): string {
  return (activeState?.id || 'ID').toLowerCase()
}

function waterLayer(kind: 'pods' | 'pou' | 'wells'): RegistryLayer | undefined {
  return registry.layers.find(item => item.id === `${statePrefix()}-${kind}` && item.ready !== false)
}

function layerPublished(layer: { ready?: boolean }): boolean {
  return layer.ready !== false
}

function selectedArea(): { kind: 'division' | 'district' | 'code'; n: number; code: string } | null {
  const value = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  if (!value) return null
  const division = /^d(\d+)$/.exec(value)
  if (division) return { kind: 'division', n: Number(division[1]), code: value }
  if (/^\d+$/.test(value)) return { kind: 'district', n: Number(value), code: value }
  return { kind: 'code', n: Number.NaN, code: value }
}

function basinNumber(): number | null {
  const area = selectedArea()
  if (!area || area.kind !== 'district') return null
  return area.n
}

function isPouLayer(id: string | undefined): boolean {
  return !!id && id.endsWith('-pou')
}

function isOutlineLayer(id: string | undefined): boolean {
  return !!id && (id.endsWith('-basins') || id.endsWith('-districts') || id.endsWith('-aquifers') || id === 'tx-edwards' || id === 'ne-ogallala')
}

function placeLinkMode(layer: RegistryLayer): 'right' | 'wdid' | 'none' {
  if (layer.placeLink === 'wdid' || layer.placeLink === 'none' || layer.placeLink === 'right') return layer.placeLink
  if (isPouLayer(layer.id) || layer.id.endsWith('-pods')) return 'right'
  return 'none'
}

function areasForStructures(ids: string[]): string[] {
  const areas = new Set<string>()
  for (const id of ids) {
    const digits = id.replace(/\D/g, '')
    if (digits.length < 5) continue
    const district = String(Number(digits.padStart(7, '0').slice(0, 2)))
    if (district !== '0') areas.add(district)
  }
  return [...areas]
}

function dataFile(folder: 'links' | 'search', prefix: string, basin: string): string {
  const name = statePrefix() === 'id' ? `${prefix}${basin}` : `${statePrefix()}-${prefix}${basin}`
  return `/data/${folder}/${name}.json`
}

function labelFor(key: string): string {
  if (key === 'b' && activeState?.areaLabel) return activeState.areaLabel
  return fieldLabel(catalog, key)
}

/** Hover tooltip plus the same sentence for assistive tech. The visible label stays the name. */
function noteControl(el: HTMLElement, text: string) {
  el.title = text
  el.setAttribute('aria-description', text)
}

function formatField(key: string, value: unknown): string {
  if (activeState?.id === 'CO' && (key === 'b' || key === 'div')) {
    const n = Number(value)
    const row = basinRows.find(item => key === 'div'
      ? item.kind === 'division' && item.div === n
      : item.kind === 'district' && item.b === n)
    if (row?.name) return `${n} — ${row.name}`
  }
  const numeric = key === 'cfs' || key === 'af'
  return numeric && Number.isFinite(Number(value)) ? formatQuantity(Number(value)) : String(value)
}

function selectedStateId(): string {
  return activeState?.id || ''
}

function currentViewBounds(): ViewBounds | null {
  if (!map) return null
  return cameraQueryBounds()
}

/** Bounds for viewport data queries. A tilted camera reports bounds out to the
 *  horizon, which can be hundreds of miles wide, so tilt falls back to a flat
 *  footprint around the center. */
function cameraQueryBounds(): ViewBounds {
  const bounds = map.getBounds()
  const center = map.getCenter()
  const canvas = map.getCanvas()
  return queryBounds({
    center: { lng: center.lng, lat: center.lat },
    zoom: map.getZoom(),
    width: canvas.clientWidth,
    height: canvas.clientHeight,
    pitch: map.getPitch(),
    reported: {
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    },
  })
}

function currentViewportStates(): string[] {
  if (viewportStateIds.length) return viewportStateIds
  return activeState?.id ? [activeState.id] : []
}

function layerInViewport(layerState: string | null | undefined): boolean {
  return layerMatchesViewport(layerState, currentViewportStates())
}

function layerShownInViewport(layer: { id: string; sourceLayer?: string | null; state?: string | null; group?: string | null }): boolean {
  return layerInViewport(layer.state) && layerFitsViewportRegion(layer, currentViewportStates())
}

function stateIdAt(lng: number, lat: number): string {
  return stateAtPoint(lng, lat, catalog.states, stateShapes) || selectedStateId()
}

function snapshotLayerChecks(): Map<string, boolean> {
  const previous = new Map<string, boolean>()
  for (const input of document.querySelectorAll<HTMLInputElement>('#layer-visibility-state input[data-layer], #land-managers-check')) {
    const id = input.dataset.layer || ''
    if (id) previous.set(id, input.checked)
  }
  for (const id of catalogVisibleIds(layerCatalog)) previous.set(id, true)
  return previous
}

function snapshotKeyMembership(): Map<string, boolean> {
  const previous = new Map<string, boolean>()
  for (const layer of registry?.layers || []) previous.set(layer.id, layerInKey(layerCatalog, layer.id))
  if (layerInKey(layerCatalog, MANAGER_LAYER_ID) || managerOverlay) previous.set(MANAGER_LAYER_ID, true)
  return previous
}

function visibilityHost(): HTMLElement {
  let host = document.getElementById('layer-visibility-state')
  if (!host) {
    host = document.createElement('div')
    host.id = 'layer-visibility-state'
    host.hidden = true
    document.body.append(host)
  }
  return host
}

function visibilityInput(layerId: string): HTMLInputElement | null {
  if (layerId === MANAGER_LAYER_ID) {
    return document.getElementById('land-managers-check') as HTMLInputElement | null
  }
  return document.querySelector<HTMLInputElement>(`#layer-visibility-state input[data-layer="${CSS.escape(layerId)}"]`)
    || document.querySelector<HTMLInputElement>(`input[data-layer="${CSS.escape(layerId)}"]`)
}

function setVisibilityChecked(layerId: string, on: boolean) {
  const input = visibilityInput(layerId)
  if (input) input.checked = on
}

function mountLayerVisibilityState() {
  if (!registry) return
  const host = visibilityHost()
  for (const layer of registry.layers) {
    if (layer.id === MANAGER_LAYER_ID) continue
    if (host.querySelector(`input[data-layer="${CSS.escape(layer.id)}"]`)) continue
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.checked = initialChecked(layer)
    input.dataset.layer = layer.id
    host.append(input)
    if (input.checked) layerCatalog = addLayerToKey(layerCatalog, layer.id)
  }
}

function syncCatalogButtons() {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-catalog-layer]')) {
    const id = button.dataset.catalogLayer || ''
    const added = layerInKey(layerCatalog, id)
    const label = button.parentElement?.querySelector('.layer-name')?.textContent || id
    button.classList.toggle('is-added', added)
    button.setAttribute('aria-pressed', added ? 'true' : 'false')
    button.textContent = added ? '✓' : '+'
    button.title = added ? 'Remove from Key' : 'Add to Key'
    button.setAttribute('aria-label', added ? `Remove ${label} from Key` : `Add ${label} to Key`)
  }
  syncPlssCatalogButton(document, layerInKey(layerCatalog, 'plss-grid'))
}

function applyCatalogVisibility(layerId: string, on: boolean) {
  setVisibilityChecked(layerId, on)
  if (layerId === MANAGER_LAYER_ID) {
    setManagerOverlay(on)
    return
  }
  setLayerVisible(layerId, on)
}

function afterCatalogChange(layerId?: string) {
  syncCatalogButtons()
  writeHash()
  syncMapLegend()
  syncGroupMasters()
  syncPresetButtons()
  syncOverlayOpacity(layerId)
  syncBasinPicker()
  if (layerId) {
    const layer = registry.layers.find(item => item.id === layerId)
    if (layer && (layer.service?.dataset === 'plss' || layer.service?.dataset === 'canals' || layer.service?.dataset === 'hunt' || layer.service?.dataset === 'access' || layer.service?.dataset === 'gauges' || layer.service?.dataset === 'taxlots' || isLiveViewportDataset(layer.service?.dataset) || isFieldViewportDataset(layer.service?.dataset) || isWildlifeAccessDataset(layer.service?.dataset) || isInfraViewportDataset(layer.service?.dataset) || isNationalOverlayDataset(layer.service?.dataset) || isEpaOverlayDataset(layer.service?.dataset) || isNaturalResourceViewportDataset(layer.service?.dataset) || isProMapViewportDataset(layer.service?.dataset) || isWave2ViewportDataset(layer.service?.dataset) || isNortheastViewportDataset(layer.service?.dataset) || isWeatherViewportDataset(layer.service?.dataset) || isClimateViewportDataset(layer.service?.dataset) || layer.service?.dataset === 'zoning')) {
      void refreshViewportLayers()
    }
    if (layerId === RADAR_LAYER_ID && layerIsVisible(layerCatalog, layerId)) retileRadar()
  } else {
    void refreshViewportLayers()
  }
}

function addCatalogLayer(layerId: string) {
  layerCatalog = addLayerToKey(layerCatalog, layerId)
  applyCatalogVisibility(layerId, true)
}

function dropCatalogLayer(layerId: string) {
  layerCatalog = removeLayerFromKey(layerCatalog, layerId)
  applyCatalogVisibility(layerId, false)
}

function setCatalogLayerShown(layerId: string, on: boolean) {
  if (!layerInKey(layerCatalog, layerId) && on) layerCatalog = addLayerToKey(layerCatalog, layerId)
  else layerCatalog = setKeyLayerVisible(layerCatalog, layerId, on)
  applyCatalogVisibility(layerId, on)
}

function reportCopy(button: HTMLButtonElement, ok: boolean) {
  const tip = button.nextElementSibling
  if (!(tip instanceof HTMLElement)) return
  window.clearTimeout(copyTimers.get(button))
  button.removeAttribute('data-copied')
  button.removeAttribute('data-failed')
  tip.textContent = ''
  button.setAttribute(ok ? 'data-copied' : 'data-failed', '')
  tip.textContent = ok ? 'Copied' : 'Copy failed'
  copyTimers.set(button, window.setTimeout(() => {
    button.removeAttribute('data-copied')
    button.removeAttribute('data-failed')
    tip.textContent = ''
  }, 2000))
}

async function copyText(button: HTMLButtonElement, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    reportCopy(button, true)
  } catch {
    reportCopy(button, false)
  }
}

function setLocateStatus(message: string, show: boolean) {
  if (!locateStatus) {
    const host = document.getElementById('locate-status')
    if (host) locateStatus = bindLocateStatus(host)
  }
  if (!locateStatus) return
  if (show) locateStatus.show(message)
  else locateStatus.hide()
}

function ensureLocateDot(lng: number, lat: number) {
  if (!map) return
  if (!locateMarker) {
    const el = document.createElement('div')
    el.className = 'gps-dot'
    el.setAttribute('aria-hidden', 'true')
    locateMarker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(map)
  } else {
    locateMarker.setLngLat([lng, lat])
  }
}

function onLocateFix(position: GeolocationPosition, fly: boolean) {
  const button = document.getElementById('locate-me') as HTMLButtonElement | null
  if (button) button.disabled = false
  const lat = position.coords.latitude
  const lon = position.coords.longitude
  setLocateStatus('', false)
  ensureLocateDot(lon, lat)
  if (fly && map) map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), 13) })
  if (fly && !isAppOffline()) void openSpotReport(lat, lon)
  locateHasFix = true
}

function onLocateError(error: GeolocationPositionError) {
  const button = document.getElementById('locate-me') as HTMLButtonElement | null
  if (button) button.disabled = false
  setLocateStatus(locateErrorMessage(error), true)
}

async function locateMe() {
  const button = $('locate-me') as HTMLButtonElement
  if (!navigator.geolocation) {
    setLocateStatus(LOCATE_UNSUPPORTED, true)
    return
  }
  if (locateWatch && locateMarker) {
    const lngLat = locateMarker.getLngLat()
    map.flyTo({ center: [lngLat.lng, lngLat.lat], zoom: Math.max(map.getZoom(), 13) })
    return
  }
  button.disabled = true
  setLocateStatus(LOCATE_FINDING, true)
  locateHasFix = false
  locateWatch = navigator.geolocation.watchPosition(
    position => onLocateFix(position, !locateHasFix),
    onLocateError,
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
  )
}

function selectionKey(layer: RegistryLayer, props: Record<string, unknown>): string {
  if (layer.id.endsWith('-wells')) {
    const basin = props.b == null || props.b === '' ? '0' : String(props.b)
    return `${basin}/${props.id ?? ''}`
  }
  return String(props.wr ?? '')
}

function currentBasemap(): BasemapId {
  const selected = document.querySelector<HTMLInputElement>('input[name="basemap"]:checked')
  const id = selected?.value
  if (id === 'streets' || id === 'terrain') return id
  return 'satellite'
}

function managersShown(): boolean {
  return managerOverlay
}

function managerOverlayPercent(): number {
  const slider = document.getElementById('land-managers-opacity') as HTMLInputElement | null
  if (!slider) return MANAGER_OVERLAY_DEFAULT_PERCENT
  return clampPercent(Number(slider.value))
}

function syncManagerOverlayChrome() {
  const check = document.getElementById('land-managers-check') as HTMLInputElement | null
  const row = document.getElementById('land-managers-opacity-row')
  const slider = document.getElementById('land-managers-opacity') as HTMLInputElement | null
  const readout = document.getElementById('land-managers-opacity-readout')
  if (check) check.checked = managerOverlay
  if (row) row.hidden = !managerOverlay
  const percent = managerOverlayPercent()
  if (slider) {
    slider.value = String(percent)
    slider.setAttribute('aria-valuetext', `${percent}%`)
  }
  if (readout) readout.textContent = `${percent}%`
}

function syncManagerRaster() {
  if (!map) return
  const layer = registry.layers.find(item => item.id === MANAGER_LAYER_ID)
  const allowed = !!layer && layerInViewport(layer.state)
  const on = allowed && managerOverlay
  const opacity = managerOverlayPercent() / 100
  for (const [paintId, owner] of paintOf) {
    if (owner.id !== MANAGER_LAYER_ID || !map.getLayer(paintId)) continue
    map.setLayoutProperty(paintId, 'visibility', on ? 'visible' : 'none')
    if (on) map.setPaintProperty(paintId, 'raster-opacity', opacity)
  }
  syncManagerOverlayChrome()
}

function writeHash() {
  if (suppressHash || !map) return
  if (apiModal?.holdsHash()) return
  const center = map.getCenter()
  const layers = catalogVisibleIds(layerCatalog)
  if (managerOverlay && !layers.includes(MANAGER_LAYER_ID)) {
    layers.push(MANAGER_LAYER_ID)
  }
  const basin = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  const opacity: Record<string, number> = {}
  for (const slider of document.querySelectorAll<HTMLInputElement>('input[data-opacity]')) {
    const id = slider.dataset.opacity || ''
    const value = clampPercent(Number(slider.value))
    const base = clampPercent(Number(slider.dataset.opacityDefault))
    if (id && value !== base) opacity[id] = value
  }
  const hash = serializeShare({
    lat: center.lat,
    lng: center.lng,
    z: map.getZoom(),
    base: currentBasemap(),
    layers,
    basin: basin || undefined,
    state: selectedStateId() || undefined,
    sel: selection ? `${selection.layer}:${selection.key}` : undefined,
    spot: openSpot ? formatSpot(openSpot.lat, openSpot.lng) : undefined,
    opacity: Object.keys(opacity).length ? opacity : undefined,
  })
  if (location.hash !== hash) history.replaceState(null, '', hash || `${location.pathname}${location.search}`)
}

function setBasemap(which: string) {
  if (!map.getLayer('basemap-terrain')) return
  if (which === 'managers') managerOverlay = true
  const id: BasemapId = which === 'streets' || which === 'terrain' ? which : 'satellite'
  map.setLayoutProperty('basemap-satellite', 'visibility', id === 'satellite' ? 'visible' : 'none')
  map.setLayoutProperty('basemap-osm', 'visibility', id === 'streets' ? 'visible' : 'none')
  map.setLayoutProperty('basemap-terrain', 'visibility', id === 'terrain' ? 'visible' : 'none')
  document.querySelectorAll<HTMLInputElement>('input[name="basemap"]').forEach(item => {
    item.checked = item.value === id
  })
  syncManagerRaster()
  syncReferenceLabels()
  syncMapLegend()
  const imagery = document.getElementById('imagery-controls')
  if (imagery) imagery.hidden = id !== 'satellite'
}

let labelsPref: LabelsPref = {}
try { labelsPref = parseLabelsPref(localStorage.getItem(LABELS_PREF_KEY)) } catch { /* private mode */ }

/** Show or hide the town and street names for the current basemap and saved choice. */
function syncReferenceLabels() {
  const on = labelsOn(currentBasemap(), labelsPref)
  syncLabelsButton(document, on)
  if (map?.getLayer('basemap-labels-places')) setLabelsVisible(map as never, on)
}

function wireLabelsToggle() {
  document.getElementById('labels-toggle')?.addEventListener('click', () => {
    const base = currentBasemap()
    labelsPref = withLabelsChoice(base, labelsPref, !labelsOn(base, labelsPref))
    writeStorage(LABELS_PREF_KEY, JSON.stringify(labelsPref))
    syncReferenceLabels()
  })
}

let radarPlayback: RadarPlayback | null = null

function weatherStateHost(): HTMLElement {
  let host = document.getElementById('weather-layer-state')
  if (!host) {
    host = document.createElement('div')
    host.id = 'weather-layer-state'
    host.hidden = true
    document.body.append(host)
  }
  return host
}

/** Keep weather visibility in the DOM for share links, without putting Weather on the research sidebar. */
function mountWeatherLayerState() {
  weatherStateHost()
  mountLayerVisibilityState()
}

function setWeatherLayer(layerId: string, on: boolean) {
  mountWeatherLayerState()
  if (on) addCatalogLayer(layerId)
  else setCatalogLayerShown(layerId, false)
  const input = visibilityInput(layerId)
  if (input) input.checked = on
  setLayerVisible(layerId, on)
  const dataset = registry.layers.find(layer => layer.id === layerId)?.service?.dataset
  if (isWeatherViewportDataset(dataset) || isClimateViewportDataset(dataset)) {
    void refreshViewportLayers()
  }
}

function weatherLayerOn(): boolean {
  return WEATHER_LAYER_IDS.some(id => fieldLayerOn(id))
}

function syncWeatherChrome() {
  const radarOn = fieldLayerOn(RADAR_LAYER_ID)
  const weather = document.getElementById(WEATHER_BUTTON_ID)
  if (weather) {
    const on = weatherLayerOn()
    weather.setAttribute('aria-pressed', on ? 'true' : 'false')
    weather.classList.toggle('is-active', on)
  }
  const clouds = document.getElementById(RADAR_CLOUDS_ID) as HTMLInputElement | null
  if (clouds) clouds.checked = fieldLayerOn(GOES_CLOUDS_LAYER_ID)
  const alerts = document.getElementById(RADAR_ALERTS_ID) as HTMLInputElement | null
  if (alerts) alerts.checked = fieldLayerOn(ALERTS_LAYER_ID)
  const wind = document.getElementById(RADAR_WIND_ID) as HTMLInputElement | null
  if (wind) wind.checked = fieldLayerOn(WIND_LAYER_ID)
  for (const row of WEATHER_POPOVER_TOGGLES) {
    const box = document.getElementById(row.id) as HTMLInputElement | null
    if (box) box.checked = fieldLayerOn(row.layerId)
  }
  const snowOpacity = document.getElementById('weather-snow-opacity')
  if (snowOpacity) snowOpacity.hidden = !fieldLayerOn(SNOW_DEPTH_LAYER_ID)
  const sweOpacity = document.getElementById('weather-swe-opacity')
  if (sweOpacity) sweOpacity.hidden = !fieldLayerOn(SNOW_SWE_LAYER_ID)
  setRadarScrubberVisible(radarOn)
}

function startRadarPlayback() {
  if (!radarPlayback) {
    radarPlayback = new RadarPlayback({
      onFrame: frame => showRadarPlaybackFrame(frame),
      prepare: frame => prepareRadarPlaybackFrame(frame),
      prefetch: frames => prefetchRadarPlaybackFrames(frames),
      cancelPending: () => cancelRadarPlaybackWork(),
    })
    bindRadarScrubber(radarPlayback)
    document.getElementById(RADAR_CLOUDS_ID)?.addEventListener('change', event => {
      const on = (event.target as HTMLInputElement).checked
      setWeatherLayer(GOES_CLOUDS_LAYER_ID, on)
      if (on) retileClouds()
      else abortGoesTiles()
      writeHash()
      syncMapLegend()
      syncWeatherChrome()
    })
    document.getElementById(RADAR_ALERTS_ID)?.addEventListener('change', event => {
      const on = (event.target as HTMLInputElement).checked
      setWeatherLayer(ALERTS_LAYER_ID, on)
      writeHash()
      syncMapLegend()
      syncWeatherChrome()
    })
    document.getElementById(RADAR_WIND_ID)?.addEventListener('change', event => {
      const on = (event.target as HTMLInputElement).checked
      setWeatherLayer(WIND_LAYER_ID, on)
      writeHash()
      syncMapLegend()
      syncWeatherChrome()
    })
  }
  setRadarScrubberVisible(true)
  radarPlayback.show(RADAR_AUTOPLAY_DEFAULT)
}

function stopRadarPlayback() {
  radarPlayback?.hide()
  radarFrame = null
  setRadarScrubberVisible(false)
}

function applyWeatherToggle(layerId: string, on: boolean) {
  setWeatherLayer(layerId, on)
  if (layerId === RADAR_LAYER_ID) {
    if (on) {
      resetRadarBreaker()
      setWeatherLayer(GOES_CLOUDS_LAYER_ID, true)
      retileClouds()
      startRadarPlayback()
    } else {
      stopRadarPlayback()
      abortRadarTiles()
    }
  }
  if (layerId === GOES_CLOUDS_LAYER_ID) {
    if (on) retileClouds()
    else abortGoesTiles()
  }
  if (layerId === SNOW_DEPTH_LAYER_ID || layerId === SNOW_SWE_LAYER_ID) {
    if (on) retileSnow()
  }
  writeHash()
  syncMapLegend()
  syncOverlayOpacity(layerId)
  syncWeatherChrome()
}

function wireWeatherToggle() {
  bindWeatherPopover(document, WEATHER_BUTTON_ID)
  for (const row of WEATHER_POPOVER_TOGGLES) {
    document.getElementById(row.id)?.addEventListener('change', event => {
      applyWeatherToggle(row.layerId, (event.target as HTMLInputElement).checked)
    })
  }
  for (const id of [SNOW_DEPTH_LAYER_ID, SNOW_SWE_LAYER_ID]) {
    document.querySelector<HTMLInputElement>(`input[data-opacity="${CSS.escape(id)}"]`)?.addEventListener('input', () => {
      syncOverlayOpacity(id)
      writeHash()
    })
  }
}

function syncImageryLabel() {
  const slider = document.getElementById('imagery-year') as HTMLInputElement | null
  const label = document.getElementById('imagery-year-value')
  if (!slider || !label) return
  const latest = imageryYears.length ? imageryYears[imageryYears.length - 1].year : Number(slider.max)
  const year = Number(slider.value)
  const current = !imageryYears.length || year >= latest
  label.textContent = current ? 'Current' : String(year)
  slider.setAttribute('aria-valuetext', current ? 'Current imagery' : String(year))
}

function applyImageryYear() {
  const slider = document.getElementById('imagery-year') as HTMLInputElement | null
  if (!slider || !map.getSource('satellite')) return
  syncImageryLabel()
  const year = Number(slider.value)
  const latest = imageryYears.length ? imageryYears[imageryYears.length - 1].year : year
  const tiles = year >= latest || !imageryYears.length
    ? CURRENT_IMAGERY_TILES
    : [waybackTileUrl(imageryYears.find(item => item.year === year)?.releaseNum || imageryYears[imageryYears.length - 1].releaseNum)]
  const source = map.getSource('satellite') as maplibregl.RasterTileSource
  source.setTiles(tiles)
}

async function loadImageryYears() {
  if (isAppOffline()) return
  try {
    const res = await fetch(WAYBACK_CONFIG)
    if (!res.ok) return
    imageryYears = waybackYears(parseWaybackConfig(await res.json())).map(item => ({
      year: item.year,
      releaseNum: item.release.releaseNum,
    }))
    const slider = document.getElementById('imagery-year') as HTMLInputElement | null
    if (!slider || !imageryYears.length) return
    slider.min = String(imageryYears[0].year)
    slider.max = String(imageryYears[imageryYears.length - 1].year)
    slider.value = slider.max
    const ends = document.getElementById('imagery-year-ends')
    if (ends) ends.textContent = `${imageryYears[0].year}–${imageryYears[imageryYears.length - 1].year}`
    applyImageryYear()
  } catch {
    /* current imagery stays in place */
  }
}

function lightDismiss(dialog: HTMLDialogElement) {
  if ('closedBy' in HTMLDialogElement.prototype) return
  let pressedOutside = false
  const outside = (event: PointerEvent) => {
    const rect = dialog.getBoundingClientRect()
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom
  }
  dialog.addEventListener('pointerdown', (event) => { pressedOutside = outside(event) })
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && outside(event)) dialog.close()
  })
}

function renderShell(reg: Registry) {
  document.title = reg.name
  document.body.classList.add('public-viewer')
  const app = $('app')
  app.innerHTML = `
    <header>
      <div class="brand">
        <img class="brand-mark" src="/favicon.svg" alt="" aria-hidden="true" width="28" height="28" decoding="async" />
        <div class="brand-text">
        <h1>${reg.name}</h1>
        <p class="subtitle">${reg.tagline}</p>
        </div>
      </div>
      <search class="header-search">
        <label for="q">Search</label>
        <input id="q" type="search" placeholder="Address, place, parcel, owner, water right, or lat, lon" autocomplete="off" aria-describedby="search-hint" role="combobox" aria-autocomplete="list" aria-controls="search-results" aria-expanded="false" />
        <p id="search-hint" class="visually-hidden">Search a street address, a place, a state, a parcel, an owner, a water-right number, or latitude and longitude. Choose a basin under Water to limit an owner search.</p>
        <div id="search-results" hidden role="listbox" aria-label="Search results"></div>
      </search>
      <div class="header-actions">
        <button type="button" id="area-watch-btn" class="header-btn header-btn-primary" title="Save a named watch area and check published updates." aria-description="Save a named watch area and check published updates.">Smart Feeds</button>
        <span class="copy">
          <button type="button" id="copy-view" class="header-btn" title="Copy a link that reopens this map view." aria-description="Copy a link that reopens this map view.">Copy link</button>
          <span class="tip" role="status"></span>
        </span>
        ${apiButtonHtml()}
        <details id="more-menu" class="more-menu">
          <summary class="header-btn">More</summary>
          <div class="more-menu-panel">
            <button type="button" id="watchlist-btn" class="header-btn" title="Saved in this browser. Does not send alerts." aria-description="Saved in this browser. Does not send alerts.">Starred</button>
            <button type="button" id="offline-open" class="header-btn" aria-expanded="false" aria-controls="offline-drawer" title="Download this map view for field use with no cell service." aria-description="Download this map view for field use with no cell service.">Offline</button>
            <button type="button" id="about-btn" class="header-btn">About &amp; sources</button>
            <button type="button" id="support-btn" class="header-btn" title="Payment addresses for this map." aria-description="Payment addresses for this map.">Support this map</button>
          </div>
        </details>
      </div>
    </header>
    <main>
      <aside id="sidebar">
        <button type="button" id="sheet-handle" class="sheet-handle" aria-expanded="false" aria-controls="sidebar">
          <span class="sheet-handle-bar" aria-hidden="true"></span>
          <span class="sheet-handle-label">Show tools</span>
        </button>
        <section id="explore-panel">
          <p id="viewport-scope" class="fine viewport-scope">Layers follow the map view.</p>
          <div id="area-slot" class="area-slot" hidden>
            <div class="picker">
              <label for="area" id="area-label">Area</label>
              <select id="area" title="The number is the state's basin or water-district code." aria-description="The number is the state's basin or water-district code.">
                <option value="">All areas</option>
              </select>
            </div>
          </div>
          <div class="preset-block">
            <div class="preset-head">
              <h2 id="presets-heading">Views</h2>
              <button type="button" id="reset-layers" class="text-link" title="Restore satellite, labels, and no data layers.">Reset layers</button>
            </div>
            <div id="view-presets" class="view-presets" role="toolbar" aria-labelledby="presets-heading"></div>
          </div>
          <h2 id="layers-heading">Layers</h2>
          <p id="state-empty" class="fine" hidden>Water rights for this state are not published here yet.</p>
          <div id="layer-toggles"></div>
          <div id="filters-slot">
            <details>
              <summary>Water filters</summary>
              <label><input type="checkbox" id="filter-gw" checked /> Groundwater</label>
              <label><input type="checkbox" id="filter-sw" checked /> Surface water</label>
              <fieldset class="year-range">
                <legend>Priority year</legend>
                <label for="year-min">From <input id="year-min" type="number" inputmode="numeric" value="1800" min="1800" max="2100" /></label>
                <label for="year-max">To <input id="year-max" type="number" inputmode="numeric" value="2026" min="1800" max="2100" /></label>
              </fieldset>
              <p class="fine">The year the water right was established.</p>
              <label class="cutoff-toggle"><input type="checkbox" id="highlight-junior" /> Highlight junior to cutoff</label>
              <label class="cutoff-year" for="cutoff-year">Cutoff year <input id="cutoff-year" type="number" inputmode="numeric" min="1800" max="2100" /></label>
              <p id="cutoff-note" class="fine">Uses the earliest active curtailment cutoff in this state or basin.</p>
            </details>
          </div>
          <p class="site-license">
            <a class="text-link" href="https://github.com/the-shop/mitnc" target="_blank" rel="noopener noreferrer">MITNC-1.0 (MIT + NO CLAUDE)</a>
          </p>
        </section>
      </aside>
      <div id="map-wrap">
        <div id="map"></div>
        <p id="smart-feed-hint" class="smart-feed-hint" hidden></p>
        <div id="smart-feed-toolbar" class="smart-feed-toolbar" hidden>
          <div class="smart-feed-toolbar-modes" role="group" aria-label="Draw tool">
            <button type="button" id="smart-feed-tool-draw" class="header-btn" aria-pressed="true">Draw</button>
            <button type="button" id="smart-feed-tool-points" class="header-btn" aria-pressed="false">Points</button>
          </div>
          <button type="button" id="smart-feed-redraw" class="header-btn">Redraw</button>
          <button type="button" id="smart-feed-clear" class="header-btn">Clear</button>
          <button type="button" id="smart-feed-cancel" class="header-btn">Cancel</button>
          <button type="button" id="smart-feed-apply" class="header-btn header-btn-primary">Apply</button>
          <span id="smart-feed-area-readout" class="smart-feed-area-readout"></span>
        </div>
        <div class="map-fabs">
          <button type="button" id="layers-fab" class="map-fab" aria-controls="sidebar" aria-expanded="false">Layers</button>
          ${mapControlHtml()}
          <button type="button" id="offline-fab" class="map-fab" aria-expanded="false" aria-controls="offline-drawer">Offline</button>
        </div>
        ${radarScrubberHtml()}
        ${weatherPopoverHtml()}
        ${locateStatusHtml()}
        <p id="offline-badge" class="offline-badge" role="status" hidden>Offline</p>
        <p id="offline-layer-note" class="offline-layer-note" role="status" hidden></p>
        <div id="field-tools-dock" class="field-tools-dock">
          <button type="button" id="field-tools-toggle" class="field-tools-toggle" aria-expanded="false" aria-controls="field-tools" aria-label="Field tools">
            Field tools
            <span id="field-tools-badge" class="field-tools-badge" hidden></span>
          </button>
          <section id="field-tools" class="field-tools" hidden aria-labelledby="field-tools-title">
            <header class="field-tools-head">
              <h2 id="field-tools-title">Field tools</h2>
              <button type="button" id="field-tools-close" class="header-btn" aria-label="Close Field tools">Close</button>
            </header>
            <div class="field-tools-body">
              <div class="tool-row">
                <button type="button" id="pin-place" class="header-btn" aria-describedby="pin-help">Pin map center</button>
                <button type="button" id="pin-drop" class="header-btn" aria-pressed="false" aria-describedby="pin-help">Drop pin</button>
                <button type="button" id="waypoints-open" class="header-btn" aria-expanded="false" aria-controls="waypoints-drawer">Waypoints</button>
                <button type="button" id="area-activity-btn" class="header-btn">Area activity</button>
              </div>
              <p id="pin-help" class="fine">Drop pin, then click the map. A long press also drops one on touch screens.</p>
              <p id="pin-note" class="fine" hidden></p>
              ${waypointsDrawerHtml()}
            </div>
          </section>
        </div>
        ${offlineDrawerHtml()}
      </div>
      <aside id="details">
        <div class="details-header">
          <h2 id="details-heading" class="details-heading">Record</h2>
          <div class="details-actions">
            <button type="button" id="save-pin" class="header-btn header-btn-primary" hidden>Save pin</button>
            <button type="button" id="copy-summary" class="header-btn">Copy summary</button>
            <button type="button" id="print-summary" class="header-btn">Print / Save PDF</button>
            <button id="close-details" type="button">Close</button>
          </div>
        </div>
        <div id="details-content"></div>
        <div id="details-lidar-footer" class="details-lidar-footer" hidden></div>
      </aside>
    </main>
    ${apiModalHtml()}
    <dialog id="about-dialog" closedby="any" aria-labelledby="about-title">
      <h1 id="about-title" tabindex="-1">About &amp; sources</h1>
      <div id="about-layers"></div>
      <form method="dialog"><button type="submit" class="header-btn">Close</button></form>
    </dialog>
    <dialog id="support-dialog" closedby="any" aria-labelledby="support-title">
      <h1 id="support-title">Support this map</h1>
      <p>Payment addresses.</p>
      <div id="support-body" class="fine">Loading…</div>
      <form method="dialog"><button type="submit" class="header-btn" autofocus>Close</button></form>
    </dialog>
    <dialog id="area-watch" aria-labelledby="area-watch-title">
      <div class="smart-feed-head">
        <h1 id="area-watch-title">Smart Feeds</h1>
        <button type="button" id="area-watch-close" class="header-btn smart-feed-close" aria-label="Close Smart Feeds">× Close</button>
      </div>
      <div class="smart-feed-body">
      <p id="smart-feed-empty" class="fine">${SMART_FEED_EMPTY_HINT}</p>
      <div id="smart-feed-saved"></div>
      <form>
        <div class="smart-feed-modes" role="radiogroup" aria-label="How to define the area">
          <label><input type="radio" name="watch-mode" value="radius" checked /> Pin + radius</label>
          <label><input type="radio" name="watch-mode" value="polygon" /> Draw area</label>
          <label id="watch-mode-boundary" hidden><input type="radio" name="watch-mode" value="boundary" /> <span id="watch-mode-boundary-label">Pick boundary</span></label>
        </div>
        <fieldset id="watch-radius">
          <legend>Radius</legend>
          <div class="radius-choices">
            <label><input type="radio" name="watch-miles" value="5" /> 5 mi</label>
            <label><input type="radio" name="watch-miles" value="15" checked /> 15 mi</label>
            <label><input type="radio" name="watch-miles" value="25" /> 25 mi</label>
            <label><input type="radio" name="watch-miles" value="50" /> 50 mi</label>
          </div>
          <p id="watch-point" class="fine">Click the map to place a pin. Drag the pin to move it.</p>
        </fieldset>
        <div id="watch-polygon" hidden>
          <p id="watch-polygon-note" class="fine">Drag on the map to draw a border, or switch to Points.</p>
          <div class="tool-row">
            <button type="button" id="smart-feed-draw" class="header-btn">Draw</button>
            <button type="button" id="smart-feed-finish" class="header-btn">Apply</button>
            <button type="button" id="smart-feed-clear-polygon" class="header-btn" disabled>Clear</button>
          </div>
        </div>
        <div id="watch-boundary" hidden>
          <div id="smart-feed-boundary-units" class="smart-feed-boundary-units" hidden></div>
          <label for="smart-feed-boundary-search">Find a boundary</label>
          <input id="smart-feed-boundary-search" type="search" maxlength="80" placeholder="Name or number" />
          <label for="smart-feed-boundary-select">Published boundary</label>
          <select id="smart-feed-boundary-select"></select>
          <p id="watch-boundary-note" class="fine">Click a highlighted boundary on the map, or pick one from the list.</p>
        </div>
        <label for="smart-feed-name">Name</label>
        <input id="smart-feed-name" type="text" maxlength="80" placeholder="Bozeman acreage" />
        <div class="tool-row">
          <button type="button" id="smart-feed-save" class="header-btn header-btn-primary">Save area</button>
        </div>
        <p id="smart-feed-save-note" class="fine smart-feed-save-note" role="status" hidden></p>
        <details class="smart-feed-more">
          <summary>Topics</summary>
          <div id="smart-feed-topics" class="smart-feed-topics"></div>
        </details>
        <details class="smart-feed-more">
          <summary>Updates, export, and delivery</summary>
          <div class="tool-row">
            <button type="button" id="smart-feed-check" class="header-btn">Check updates</button>
          </div>
          <h2>What's here now</h2>
          <p id="whats-new-count" class="fine">${SMART_FEED_EMPTY_HINT}</p>
          <ul id="whats-new"></ul>
          <p id="watch-coverage" class="fine"></p>
          <p id="smart-feed-diff" class="fine" hidden></p>
          <h2>Export</h2>
          <p class="fine">Download the area and a feed spec for your own reader or agent.</p>
          <div class="tool-row">
            <button type="button" id="smart-feed-geojson" class="header-btn">GeoJSON</button>
            <button type="button" id="smart-feed-json" class="header-btn">Feed JSON</button>
            <button type="button" id="smart-feed-rss" class="header-btn">RSS</button>
          </div>
          <h2>Hosted delivery</h2>
          <p class="fine">Email digest, SMS, and webhook / x402 delivery are coming soon. Saved areas stay in this browser. Checks use published records. Unwired topics stay marked coming soon.</p>
        </details>
      </form>
      </div>
    </dialog>
    <dialog id="activity-dialog" closedby="any" aria-labelledby="activity-title">
      <div class="activity-head">
        <h1 id="activity-title" tabindex="-1">Area activity</h1>
        <form method="dialog"><button type="submit" class="header-btn">Close</button></form>
      </div>
      <p id="activity-example" class="fine" hidden>Sample notices. An agency did not issue them.</p>
      <label for="activity-days">How far back</label>
      <select id="activity-days">
        <option value="30">30 days</option>
        <option value="90" selected>90 days</option>
        <option value="365">365 days</option>
      </select>
      <div id="activity-chips" role="group" aria-label="Notice type"></div>
      <ul id="activity-list"></ul>
      <p id="activity-none" class="fine" hidden>No dated activity for this area.</p>
    </dialog>
  `
  lightDismiss($('api-dialog') as HTMLDialogElement)
  lightDismiss($('about-dialog') as HTMLDialogElement)
  lightDismiss($('support-dialog') as HTMLDialogElement)
  lightDismiss($('activity-dialog') as HTMLDialogElement)
  const areaDialog = $('area-watch') as HTMLDialogElement
  areaDialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    closeSmartFeedDialog()
  })
  areaDialog.addEventListener('close', () => {
    smartFeedDrawing = false
    stopSmartFeedStroke()
    document.body.classList.remove('smart-feed-open', 'smart-feed-drawing')
    paintSmartFeedOverlay()
    syncSmartFeedPinMarker()
    syncSmartFeedMapChrome()
  })
}

function closeSmartFeedDialog() {
  smartFeedDrawing = false
  stopSmartFeedStroke()
  const dialog = document.getElementById('area-watch') as HTMLDialogElement | null
  if (dialog?.open) dialog.close()
  document.body.classList.remove('smart-feed-open', 'smart-feed-drawing')
  paintSmartFeedOverlay()
  syncSmartFeedPinMarker()
  syncSmartFeedMapChrome()
}

function syncSheet() {
  const narrow = window.matchMedia('(max-width: 768px)').matches
  if (!narrow) document.body.classList.remove('sheet-collapsed', 'sheet-expanded')
  else if (!document.body.classList.contains('sheet-expanded')) document.body.classList.add('sheet-collapsed')
  const handle = $('sheet-handle')
  const open = document.body.classList.contains('sheet-expanded')
  handle.setAttribute('aria-expanded', open ? 'true' : 'false')
  const label = handle.querySelector('.sheet-handle-label')
  if (label) label.textContent = open ? 'Hide tools' : 'Show tools'
  const fab = document.getElementById('layers-fab')
  if (fab) fab.setAttribute('aria-expanded', open ? 'true' : 'false')
}

function swatchMark(swatch: LegendSwatch): HTMLSpanElement {
  const mark = document.createElement('span')
  const shape = swatch.shape || 'circle'
  mark.className = `legend-swatch ${shape}${swatch.small ? ' small' : ''}${swatch.mark ? ` ${swatch.mark}` : ''}`
  mark.style.setProperty('--swatch', swatch.color)
  if (swatch.stroke) mark.style.setProperty('--swatch-stroke', swatch.stroke)
  if (shape === 'square') {
    const mix = Math.round((swatch.opacity ?? 0.35) * 100)
    mark.style.background = `color-mix(in srgb, ${swatch.color} ${mix}%, transparent)`
  }
  mark.title = swatch.label
  return mark
}

function fixtureParcel(): boolean {
  return new URLSearchParams(location.search).get('fixture') === 'parcel'
}

function stage2Fixture(): boolean {
  return new URLSearchParams(location.search).get('fixture') === 'stage2'
}

const STAGE2_ON = new Set(['id-pou', 'id-pods', 'nfhl-flood', 'ssurgo-soils', 'nhd-streams', 'nhd-waterbodies'])

function nestId(layerId: string): string {
  if (layerId.endsWith('-pods')) return 'filters-slot'
  return ''
}


function initialChecked(layer: RegistryLayer): boolean {
  const fallback = layer.defaultOn || (stage2Fixture() && STAGE2_ON.has(layer.id))
  const shareLayers = parseShare(location.hash).layers
  if (!shareLayers) return layerChecked(fallback, shareLayers, layer.id)
  return shareLayerOn(layer, shareLayers, registry.layers, fallback)
}

function initialOpacity(layer: RegistryLayer): number {
  const saved = parseShare(location.hash).opacity?.[layer.id]
  return saved == null ? defaultOpacityPercent(layer) : clampPercent(saved)
}

function mountContourInterval(block: HTMLElement, layerId: string) {
  const row = document.createElement('div')
  row.className = 'contour-interval'
  row.hidden = !layerIsVisible(layerCatalog, layerId)
  const selectId = 'contour-interval'
  const label = document.createElement('label')
  label.htmlFor = selectId
  label.textContent = 'Interval'
  const select = document.createElement('select')
  select.id = selectId
  select.dataset.contourInterval = 'true'
  for (const item of CONTOUR_INTERVALS) {
    const option = document.createElement('option')
    option.value = item.id
    option.textContent = item.label
    select.append(option)
  }
  select.value = contourInterval
  select.addEventListener('change', () => {
    const next = CONTOUR_INTERVALS.find(item => item.id === select.value)?.id || DEFAULT_CONTOUR_INTERVAL
    contourInterval = next
    applyContourInterval()
  })
  row.append(label, select)
  block.append(row)
}

function applyContourInterval() {
  if (!map) return
  const source = map.getSource('src-usgs-contours') as maplibregl.RasterTileSource | undefined
  if (!source) return
  source.setTiles([contourTiles(contourInterval)])
}

function mountOpacityControl(block: HTMLElement, layer: RegistryLayer) {
  const fallback = defaultOpacityPercent(layer)
  const percent = initialOpacity(layer)
  const row = document.createElement('div')
  row.className = 'opacity-control'
  row.hidden = !layerIsVisible(layerCatalog, layer.id)
  const sliderId = `opacity-${layer.id}`
  const label = document.createElement('label')
  label.htmlFor = sliderId
  label.append('Opacity ')
  const readout = document.createElement('span')
  readout.className = 'opacity-readout'
  readout.textContent = `${percent}%`
  label.append(readout)
  const slider = document.createElement('input')
  slider.type = 'range'
  slider.id = sliderId
  slider.min = '0'
  slider.max = '100'
  slider.step = '1'
  slider.value = String(percent)
  slider.dataset.opacity = layer.id
  slider.dataset.opacityDefault = String(fallback)
  slider.setAttribute('aria-valuemin', '0')
  slider.setAttribute('aria-valuemax', '100')
  slider.setAttribute('aria-valuetext', `${percent}%`)
  slider.addEventListener('input', () => {
    syncOverlayOpacity(layer.id)
    writeHash()
  })
  row.append(label, slider)
  block.append(row)
}

function overlayPercent(layerId: string): number {
  const slider = document.querySelector<HTMLInputElement>(`input[data-opacity="${CSS.escape(layerId)}"]`)
  if (!slider) {
    const layer = registry.layers.find(item => item.id === layerId)
    return layer ? defaultOpacityPercent(layer) : 100
  }
  return clampPercent(Number(slider.value))
}

function styleOpacity(layer: RegistryLayer, paintId: string, key: string): number | undefined {
  if (isWeatherRasterPaintId(paintId)) {
    const value = layer.service?.opacity
    return typeof value === 'number' ? value : undefined
  }
  const index = Number(paintId.slice(paintId.lastIndexOf('--') + 2))
  if (!Number.isInteger(index)) return undefined
  const value = layer.styles[index]?.paint?.[key]
  return typeof value === 'number' ? value : undefined
}

function applyOverlayOpacity(layerId: string, percent: number) {
  if (!map) return
  if (layerId === RADAR_LAYER_ID) radarPlane?.setOpacity(radarPlaneOpacity())
  if (layerId === GOES_CLOUDS_LAYER_ID) cloudsPlane?.setOpacity(cloudsPlaneOpacity())
  const layer = registry.layers.find(item => item.id === layerId)
  if (layerId === MANAGER_LAYER_ID) {
    syncManagerRaster()
    return
  }
  if (!layer || (layer.group !== 'terrain' && layer.group !== 'climate' && layer.id !== SNOW_DEPTH_LAYER_ID && layer.id !== SNOW_SWE_LAYER_ID)) return
  const fallback = defaultOpacityPercent(layer)
  for (const [paintId, owner] of paintOf) {
    if (owner.id !== layerId || !map.getLayer(paintId)) continue
    const kind = map.getLayer(paintId)?.type
    if (kind === 'raster') map.setPaintProperty(paintId, 'raster-opacity', paintOpacity(styleOpacity(layer, paintId, 'raster-opacity'), percent, fallback))
    else if (kind === 'fill') map.setPaintProperty(paintId, 'fill-opacity', paintOpacity(styleOpacity(layer, paintId, 'fill-opacity'), percent, fallback))
    else if (kind === 'line') map.setPaintProperty(paintId, 'line-opacity', paintOpacity(styleOpacity(layer, paintId, 'line-opacity'), percent, fallback))
    else if (kind === 'circle') map.setPaintProperty(paintId, 'circle-opacity', paintOpacity(styleOpacity(layer, paintId, 'circle-opacity'), percent, fallback))
  }
}

function restoreOverlaySliders(state: ShareState) {
  for (const slider of document.querySelectorAll<HTMLInputElement>('input[data-opacity]')) {
    const id = slider.dataset.opacity || ''
    const base = slider.dataset.opacityDefault || '100'
    const next = state.opacity?.[id]
    slider.value = String(next == null ? clampPercent(Number(base)) : clampPercent(next))
  }
}

function syncOverlayOpacity(layerId?: string) {
  const sliders = layerId
    ? [...document.querySelectorAll<HTMLInputElement>(`input[data-opacity="${CSS.escape(layerId)}"]`)]
    : [...document.querySelectorAll<HTMLInputElement>('input[data-opacity]')]
  for (const slider of sliders) {
    const id = slider.dataset.opacity || ''
    const row = slider.closest('.opacity-control')
    if (row instanceof HTMLElement) row.hidden = !layerIsVisible(layerCatalog, id) && !(id === MANAGER_LAYER_ID && managerOverlay)
    const percent = clampPercent(Number(slider.value))
    slider.value = String(percent)
    const readout = slider.parentElement?.querySelector('.opacity-readout')
    if (readout) readout.textContent = `${percent}%`
    slider.setAttribute('aria-valuetext', `${percent}%`)
    slider.style.setProperty('--attr-min', '0')
    slider.style.setProperty('--attr-max', '100')
    slider.style.setProperty('--control-value', String(percent))
    applyOverlayOpacity(id, percent)
  }
}

function layerToggleTitle(layer: RegistryLayer): string {
  const menuTitle = layerMenuTitle(layer)
  const count = layer.count == null ? '' : ` (${layer.count.toLocaleString('en-US')})`
  const states = currentViewportStates()
  const own = (layer.state || '').trim()
  if (states.length > 1 && own && own !== 'US' && !own.includes(',')) {
    const name = catalog.states.find(state => state.id === own)?.name || own
    return `${menuTitle} · ${name}${count}`
  }
  return `${menuTitle}${count}`
}

function appendGroupLayers(body: HTMLElement, groupId: string) {
  for (const layer of registry.layers) {
    if ((layer.group || 'water') !== groupId) continue
    if (!layerShownInViewport(layer) || !layerPublished(layer)) continue
    if (layer.id === MANAGER_LAYER_ID) continue
    const block = document.createElement('div')
    block.className = 'layer-block'
    if (layer.sourceLayer === 'plss') {
      const count = layer.count == null ? '' : ` (${layer.count.toLocaleString('en-US')})`
      mountPlssControls(block, {
        title: `${layer.title}${count}`,
        checked: layerInKey(layerCatalog, layer.id),
        onParent: (added) => {
          trackMapEvent('layer_toggle', { layer: layer.id, meta: added ? 'on' : 'off' })
          if (added) addCatalogLayer(layer.id)
          else dropCatalogLayer(layer.id)
          afterCatalogChange(layer.id)
          syncGroupMaster(groupId)
        },
        onPart: () => { void refreshViewportLayers() },
      })
      if (block.childNodes.length) body.append(block)
      continue
    }
    if (layer.kind === 'vector' || layer.kind === 'geojson' || layer.kind === 'service') {
      const row = document.createElement('div')
      row.className = 'layer-item'
      const add = document.createElement('button')
      add.type = 'button'
      add.className = 'layer-add'
      add.dataset.catalogLayer = layer.id
      add.dataset.layer = layer.id
      const added = layerInKey(layerCatalog, layer.id)
      add.classList.toggle('is-added', added)
      add.setAttribute('aria-pressed', added ? 'true' : 'false')
      add.textContent = added ? '✓' : '+'
      add.title = added ? 'Remove from Key' : 'Add to Key'
      const menuTitle = layerMenuTitle(layer)
      const name = document.createElement('span')
      name.className = 'layer-name'
      name.textContent = layerToggleTitle(layer)
      add.setAttribute('aria-label', added ? `Remove ${name.textContent} from Key` : `Add ${name.textContent} to Key`)
      if (menuTitle !== layer.title) noteControl(add, layer.title)
      add.addEventListener('click', () => {
        const next = !layerInKey(layerCatalog, layer.id)
        trackMapEvent('layer_toggle', { layer: layer.id, meta: next ? 'on' : 'off' })
        layerCatalog = toggleCatalogLayer(layerCatalog, layer.id)
        applyCatalogVisibility(layer.id, next)
        afterCatalogChange(layer.id)
        syncGroupMaster(groupId)
      })
      row.append(add, name)
      block.append(row)
      if (groupId === 'terrain' || (groupId === 'climate' && layer.service?.mode === 'raster')) mountOpacityControl(block, layer)
      if (layer.id === 'usgs-contours') mountContourInterval(block, layer.id)
      const hintText = sidebarNote(layer)
      if (hintText) {
        const hint = document.createElement('p')
        hint.className = 'fine'
        hint.textContent = hintText
        block.append(hint)
      }
    }
    const nest = document.getElementById(nestId(layer.id))
    if (nest) block.append(nest)
    if (block.childNodes.length) body.append(block)
  }
}

/** Fill the imagery overlays in the Map popover with the layers of the terrain group. */
function mountImageryOverlays() {
  const host = document.getElementById('group-terrain')
  const fieldset = document.getElementById('imagery-overlays')
  if (!host) return
  host.replaceChildren()
  appendGroupLayers(host, 'terrain')
  if (host.childNodes.length > 0) mountGroupMaster('terrain', host)
  if (fieldset) fieldset.hidden = false
  syncLidarMenu()
}

const sidebarGroupOpen = new Map<string, boolean>()

function snapshotSidebarGroupOpen() {
  const groups = [...document.querySelectorAll<HTMLElement>('#layer-toggles .layer-group')].map(group => ({
    id: group.id.replace(/^group-/, ''),
    open: group.classList.contains('is-open'),
  }))
  snapshotSidebarGroups(groups, sidebarGroupOpen)
}

function renderToggles() {
  const host = $('layer-toggles')
  const parked = $('explore-panel')
  snapshotSidebarGroupOpen()
  for (const id of ['filters-slot', 'state-empty', 'area-slot']) {
    const slot = document.getElementById(id)
    if (slot) parked.append(slot)
  }
  mountWeatherLayerState()
  const previous = snapshotLayerChecks()
  const previousKey = snapshotKeyMembership()
  host.replaceChildren()
  const selected = selectedStateId()
  const groups = visibleGroups(
    parseGroups(registry.groups),
    registry.layers,
    selected,
    (layerState) => layerInViewport(layerState),
    layer => layerPublished(layer) && layerFitsViewportRegion(layer, currentViewportStates()),
  )
  const section = document.createElement('section')
  section.className = 'layer-groups'
  section.setAttribute('aria-labelledby', 'layers-heading')
  let water = false
  for (const layer of registry.layers) {
    const shown = layerShownInViewport(layer) && layerPublished(layer)
    if (shown && (layer.id.endsWith('-pou') || layer.id.endsWith('-pods') || layer.id.endsWith('-wells'))) water = true
  }
  const empty = document.getElementById('state-empty')
  if (empty) empty.hidden = water || !selected
  for (const group of groups) {
    // Elevation overlays and the imagery slot live in the Map popover on the map canvas.
    if (group.id === 'terrain' || group.id === 'imagery' || group.id === 'weather') continue
    const details = document.createElement('section')
    details.className = 'layer-group'
    details.id = `group-${group.id}`
    const opened = sidebarGroupShouldOpen(group.id, sidebarGroupOpen)
    const summary = document.createElement('button')
    summary.type = 'button'
    summary.className = 'layer-group-header'
    fillGroupSummary(summary, group.title, group.id)
    const body = document.createElement('div')
    body.className = 'layer-group-body'
    body.id = `group-body-${group.id}`
    summary.setAttribute('aria-controls', body.id)
    if (group.id === 'water' && empty) body.append(empty)
    if (group.id === 'water') {
      const areaSlot = document.getElementById('area-slot')
      if (areaSlot) body.prepend(areaSlot)
    }
    appendGroupLayers(body, group.id)
    if (groupHasMasterToggle(group.id) && body.querySelector('[data-catalog-layer], [data-layer]')) {
      mountGroupMaster(group.id, body)
    }
    summary.addEventListener('click', () => setLayerGroupOpen(details, !details.classList.contains('is-open')))
    details.append(summary, body)
    setLayerGroupOpen(details, Boolean(opened))
    section.append(details)
  }
  host.append(section)
  mountImageryOverlays()
  if (previous.size) {
    for (const layer of registry.layers) {
      if (!layerShownInViewport(layer) || !layerPublished(layer)) continue
      const visible = inheritLayerOn(layer, previous, registry.layers)
      const inKey = previousKey.has(layer.id) ? Boolean(previousKey.get(layer.id)) : inheritLayerOn(layer, previousKey, registry.layers)
      if (inKey) layerCatalog = addLayerToKey(layerCatalog, layer.id)
      else layerCatalog = removeLayerFromKey(layerCatalog, layer.id)
      if (inKey && !visible) layerCatalog = setKeyLayerVisible(layerCatalog, layer.id, false)
      setVisibilityChecked(layer.id, visible && inKey)
    }
  }
  syncCatalogButtons()
  const managerBox = document.getElementById('land-managers-check') as HTMLInputElement | null
  if (managerBox) managerOverlay = managerBox.checked
  syncManagerRaster()
  renderViewPresets()
  syncBasinPicker()
  syncMapLegend()
  const filtersSlot = document.getElementById('filters-slot')
  if (filtersSlot) filtersSlot.hidden = filtersSlot.parentElement === parked
  syncLayerVisibility()
  syncGroupMasters()
  syncViewportScopeLabel()
}

function publishedPresetLayers(): Array<{ id: string; sourceLayer?: string | null; group?: string | null; state?: string | null }> {
  return filterLayersForViewport(
    registry.layers.filter(layer => layerPublished(layer)),
    currentViewportStates(),
    state => layerInViewport(state),
  )
}

function overlayLayerIds(): string[] {
  return publishedPresetLayers().map(layer => layer.id)
}

function currentlyOnLayers(): string[] {
  const on = catalogVisibleIds(layerCatalog)
  if (managersShown() && !on.includes(MANAGER_LAYER_ID)) on.push(MANAGER_LAYER_ID)
  return on
}

function setManagerOverlay(on: boolean) {
  managerOverlay = on
  syncManagerRaster()
  syncMapLegend()
  syncGroupCount('imagery')
}

function applyViewPreset(preset: ViewPresetId) {
  const layers = publishedPresetLayers()
  const available = overlayLayerIds()
  const next = new Set(applyPresetLayers(available, currentlyOnLayers(), presetLayerIds(layers, preset)))
  layerCatalog = applyPresetToKey(layerCatalog, available, [...next])
  for (const id of available) {
    const on = next.has(id)
    if (id === MANAGER_LAYER_ID) setManagerOverlay(on)
    else {
      setVisibilityChecked(id, on)
      setLayerVisible(id, on)
    }
  }
  syncCatalogButtons()
  const basemap = basemapAfterPreset({ base: currentBasemap(), managerOverlay }, [...next])
  setManagerOverlay(basemap.managerOverlay)
  if (basemap.base !== currentBasemap()) setBasemap(basemap.base)
  syncLayerVisibility()
  syncGroupMasters()
  syncOverlayOpacity()
  syncBasinPicker()
  void refreshViewportLayers()
  writeHash()
  syncPresetButtons()
}

function setLayerGroupOpen(group: HTMLElement, open: boolean) {
  group.classList.toggle('is-open', open)
  const header = group.querySelector('.layer-group-header')
  const body = group.querySelector('.layer-group-body')
  header?.setAttribute('aria-expanded', open ? 'true' : 'false')
  if (body instanceof HTMLElement) body.hidden = !open
  rememberSidebarGroup(group.id.replace(/^group-/, ''), open, sidebarGroupOpen)
}

function collapseSidebarGroups() {
  for (const group of document.querySelectorAll<HTMLElement>('#layer-toggles .layer-group')) {
    setLayerGroupOpen(group, false)
  }
}

function resetLayersToDefaults() {
  if (!registry) return
  layerCatalog = resetLayerCatalog(registry.layers.filter(layer => layer.defaultOn).map(layer => layer.id))
  for (const layer of registry.layers) {
    if (!layerShownInViewport(layer) || !layerPublished(layer)) continue
    const on = Boolean(layer.defaultOn)
    setVisibilityChecked(layer.id, on)
    if (layer.id !== MANAGER_LAYER_ID) setLayerVisible(layer.id, on)
  }
  setManagerOverlay(false)
  syncCatalogButtons()
  const satellite = document.querySelector<HTMLInputElement>('input[name="basemap"][value="satellite"]')
  if (satellite) satellite.checked = true
  setBasemap('satellite')
  labelsPref = withLabelsChoice('satellite', labelsPref, true)
  writeStorage(LABELS_PREF_KEY, JSON.stringify(labelsPref))
  syncReferenceLabels()
  collapseSidebarGroups()
  stopRadarPlayback()
  setWeatherLayer(GOES_CLOUDS_LAYER_ID, false)
  setWeatherLayer(ALERTS_LAYER_ID, false)
  setWeatherLayer(WIND_LAYER_ID, false)
  setWeatherLayer(SNOW_DEPTH_LAYER_ID, false)
  setWeatherLayer(SNOW_SWE_LAYER_ID, false)
  abortGoesTiles()
  syncLayerVisibility()
  syncGroupMasters()
  syncOverlayOpacity()
  syncBasinPicker()
  syncWeatherChrome()
  void refreshViewportLayers()
  writeHash()
  syncPresetButtons()
}

function syncBasinPicker() {
  const slot = document.getElementById('area-slot')
  if (!slot) return
  const preset = registry
    ? activePresetId(overlayLayerIds(), currentlyOnLayers(), publishedPresetLayers()) === 'water'
    : false
  const show = basinPickerVisible(currentlyOnLayers(), preset, Boolean(activeState?.areasPath))
  slot.hidden = !show
}

function renderViewPresets() {
  const host = document.getElementById('view-presets')
  if (!host) return
  host.replaceChildren()
  for (const preset of presetsForViewport(publishedPresetLayers())) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'preset-btn'
    button.dataset.preset = preset.id
    button.textContent = preset.label
    button.addEventListener('click', () => applyViewPreset(preset.id))
    host.append(button)
  }
  syncPresetButtons()
}

function syncPresetButtons() {
  const host = document.getElementById('view-presets')
  if (!host || !registry) return
  const active = activePresetId(overlayLayerIds(), currentlyOnLayers(), publishedPresetLayers())
  for (const button of host.querySelectorAll<HTMLButtonElement>('.preset-btn')) {
    const on = button.dataset.preset === active
    button.classList.toggle('active', on)
    button.setAttribute('aria-pressed', on ? 'true' : 'false')
  }
}

function cutoffYearValue(): number | null {
  const input = document.getElementById('cutoff-year') as HTMLInputElement | null
  const typed = input ? Number(input.value) : Number.NaN
  if (Number.isFinite(typed) && typed >= 1800 && typed <= 2100) return typed
  const area = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  const cutoff = earliestCutoff(activeCutoffs(curtailmentRecords, selectedStateId(), area))
  if (!cutoff) return null
  return Number(cutoff.slice(0, 4))
}

function syncCutoffControl() {
  const input = document.getElementById('cutoff-year') as HTMLInputElement | null
  const note = document.getElementById('cutoff-note')
  if (!input) return
  const area = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  const cutoff = earliestCutoff(activeCutoffs(curtailmentRecords, selectedStateId(), area))
  if (cutoff && !input.value) input.value = cutoff.slice(0, 4)
  if (note) {
    note.textContent = cutoff
      ? `Active cutoff ${cutoff}. Junior rights have a later priority year.`
      : 'No active curtailment cutoff is published for this area. Enter a year to highlight junior rights.'
  }
}

function paintKey(paintId: string, prop: string): string {
  return `${paintId}:${prop}`
}

function applyJuniorHighlight() {
  if (!map) return
  const toggle = document.getElementById('highlight-junior') as HTMLInputElement | null
  const year = cutoffYearValue()
  const on = Boolean(toggle?.checked && year != null)
  for (const [paintId, layer] of paintOf) {
    if (!map.getLayer(paintId)) continue
    const water = layer.id.endsWith('-pods') || layer.id.endsWith('-pou') || layer.id.endsWith('-wells')
    if (!water) continue
    const type = map.getLayer(paintId)?.type
    const prop = type === 'circle' ? 'circle-color' : type === 'fill' ? 'fill-color' : type === 'line' ? 'line-color' : ''
    if (!prop) continue
    const key = paintKey(paintId, prop)
    if (!originalPaint.has(key)) originalPaint.set(key, map.getPaintProperty(paintId, prop))
    const base = originalPaint.get(key)
    map.setPaintProperty(
      paintId,
      prop,
      (on && year != null ? highlightJuniorPaint(base, year, '#dc2626') : base) as string,
    )
  }
}

function setLayerVisible(layerId: string, on: boolean) {
  if (!map) return
  if (layerId === HARDINESS_LAYER_ID) {
    syncHardinessLayer()
    return
  }
  if (layerId === CURTAILMENT_LAYER_ID) {
    syncCurtailmentLayer()
    return
  }
  if (layerId === RADAR_LAYER_ID) {
    // Hung radar fetches hold MapLibre's shared image slots, so switching off frees them at once.
    if (on) resetRadarBreaker()
    else abortRadarTiles()
    ensureWeatherDoubleBuffers()
  }
  if (layerId === GOES_CLOUDS_LAYER_ID) {
    if (!on) abortGoesTiles()
    else ensureWeatherDoubleBuffers()
  }
  for (const [paintId, owner] of paintOf) {
    if (owner.id !== layerId || !map.getLayer(paintId)) continue
    map.setLayoutProperty(paintId, 'visibility', on ? 'visible' : 'none')
  }
  if (!on && spotlightLayerIds.includes(layerId)) restoreKeySpotlight()
  if (layerId === RADAR_LAYER_ID) syncRadarMode(on)
  if (layerId === GOES_CLOUDS_LAYER_ID) syncCloudMode(on)
  syncCountyCoverage()
  syncBasinPicker()
}

function fillGroupSummary(summary: HTMLElement, title: string, groupId: string) {
  const name = document.createElement('span')
  name.className = 'layer-group-title'
  name.textContent = title
  const count = document.createElement('span')
  count.className = 'layer-group-count'
  count.dataset.groupCount = groupId
  summary.replaceChildren(name, count)
}

function groupCatalogIds(groupId: string): string[] {
  const group = document.getElementById(`group-${groupId}`)
  if (!group) return []
  return [...group.querySelectorAll<HTMLElement>('[data-catalog-layer]')]
    .map(node => node.dataset.catalogLayer || '')
    .filter(Boolean)
}

function groupLayerInputs(groupId: string): HTMLInputElement[] {
  const group = document.getElementById(`group-${groupId}`)
  if (!group) return []
  return [...group.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-layer]')]
}

function sectionLayerInputs(groupId: string): boolean[] {
  if (groupId === 'imagery') return groupCatalogIds('terrain').map(id => layerInKey(layerCatalog, id))
  const catalog = groupCatalogIds(groupId)
  if (catalog.length) return catalog.map(id => layerInKey(layerCatalog, id))
  return groupLayerInputs(groupId).map(box => box.checked)
}

function syncGroupMaster(groupId: string) {
  const input = document.querySelector<HTMLInputElement>(`input[data-group-toggle="${groupId}"]`)
  if (!input) return
  applyGroupCheck(input, groupCatalogIds(groupId).map(id => layerInKey(layerCatalog, id)))
}

function syncGroupCount(groupId: string) {
  const node = document.querySelector<HTMLElement>(`[data-group-count="${groupId}"]`)
  if (!node) return
  const { on, total } = groupActiveCount(sectionLayerInputs(groupId))
  if (groupId === 'imagery') {
    // Badge on the Map button: how many imagery overlays are on.
    const lidarOn = lidarOverlay.active ? 1 : 0
    const managersOn = managerOverlay ? 1 : 0
    const count = on + lidarOn + managersOn
    node.hidden = count === 0
    node.textContent = imageryBadgeText(count)
    node.setAttribute('aria-label', imageryBadgeLabel(count))
    node.closest('button')?.setAttribute('title', count ? `Map style, imagery (${imageryBadgeLabel(count)}), and 3D terrain` : 'Map style, imagery, and 3D terrain')
    return
  }
  node.hidden = total === 0
  node.textContent = formatGroupCount(on, total)
  node.classList.toggle('is-active', on > 0)
  node.setAttribute('aria-label', `${on} of ${total} layers on`)
}

function syncGroupCounts() {
  for (const node of document.querySelectorAll<HTMLElement>('[data-group-count]')) {
    const groupId = node.dataset.groupCount
    if (groupId) syncGroupCount(groupId)
  }
}

function syncGroupMasters() {
  for (const input of document.querySelectorAll<HTMLInputElement>('input[data-group-toggle]')) {
    const groupId = input.dataset.groupToggle
    if (groupId) syncGroupMaster(groupId)
  }
  syncGroupCounts()
}

function mountGroupMaster(groupId: string, body: HTMLElement) {
  const row = document.createElement('label')
  row.className = 'layer-item'
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.dataset.groupToggle = groupId
  input.checked = false
  input.indeterminate = false
  input.addEventListener('change', () => {
    input.indeterminate = false
    const ids = groupCatalogIds(groupId)
    const turnOn = !(ids.length > 0 && ids.every(id => layerInKey(layerCatalog, id)))
    trackMapEvent('layer_toggle', { layer: groupId, meta: turnOn ? 'group-on' : 'group-off' })
    layerCatalog = toggleGroupInKey(layerCatalog, ids)
    for (const id of ids) applyCatalogVisibility(id, turnOn)
    writeHash()
    syncMapLegend()
    syncCatalogButtons()
    syncGroupMaster(groupId)
    syncGroupCounts()
    syncPresetButtons()
    syncOverlayOpacity()
    syncBasinPicker()
    void refreshViewportLayers()
  })
  const name = document.createElement('span')
  name.textContent = 'All in this group'
  noteControl(input, 'Turn every layer in this group on or off.')
  row.append(input, name)
  body.prepend(row)
}

function syncLayerVisibility() {
  if (!mapLive) return
  for (const [paintId, layer] of paintOf) {
    if (!map.getLayer(paintId)) continue
    if (layer.id === MANAGER_LAYER_ID) {
      syncManagerRaster()
      continue
    }
    const allowed = layerShownInViewport(layer)
    const on = allowed && layerIsVisible(layerCatalog, layer.id)
    map.setLayoutProperty(paintId, 'visibility', on ? 'visible' : 'none')
  }
  restoreKeySpotlight()
  syncMapLegend()
  syncHardinessLayer()
  syncCurtailmentLayer()
  syncOverlayOpacity()
  syncRadarMode()
  syncCloudMode()
  syncCountyCoverage()
}

let hardinessNote = ''

function legendLayerOn(): Set<string> {
  const on = new Set<string>()
  for (const layer of registry.layers) {
    if (!layerShownInViewport(layer) || !layerPublished(layer)) continue
    if (layer.id === MANAGER_LAYER_ID) {
      if (managersShown()) on.add(layer.id)
      continue
    }
    if (layerIsVisible(layerCatalog, layer.id)) on.add(layer.id)
  }
  return on
}

function keyLayersListed(): Set<string> {
  const listed = new Set<string>()
  for (const layer of registry.layers) {
    if (!layerShownInViewport(layer) || !layerPublished(layer)) continue
    if (layerInKey(layerCatalog, layer.id)) listed.add(layer.id)
  }
  if (layerInKey(layerCatalog, MANAGER_LAYER_ID) || managerOverlay) listed.add(MANAGER_LAYER_ID)
  return listed
}

function legendSectionLayerIds(section: ReturnType<typeof mapLegendSections>[number]): string[] {
  return section.layerIds?.length ? section.layerIds : [section.id]
}

function bindPolygonKeySection(block: HTMLElement, header: HTMLElement, layerIds: string[]) {
  const polygonIds = layerIds.filter(id => isPolygonStackLayer(registry.layers.find(layer => layer.id === id)))
  if (!polygonIds.length) return
  const visiblePolygons = polygonIds.filter(id => layerIsVisible(layerCatalog, id) || (id === MANAGER_LAYER_ID && managersShown()))
  if (!visiblePolygons.length) return
  block.classList.add('is-polygon')
  block.dataset.layerIds = visiblePolygons.join(',')
  header.tabIndex = 0
  header.classList.add('map-legend-polygon-header')
  const active = activePolygonIds()
  if (showsFrontForSection(visiblePolygons, active)) {
    const front = document.createElement('button')
    front.type = 'button'
    front.className = 'map-legend-front'
    front.textContent = '↑ Top'
    front.title = 'Move this polygon layer to the top'
    front.setAttribute('aria-label', 'Move this polygon layer to the top')
    front.addEventListener('click', event => {
      event.preventDefault()
      event.stopPropagation()
      promoteKeyPolygons(visiblePolygons)
    })
    const remove = header.querySelector('.map-legend-remove')
    if (remove) header.insertBefore(front, remove)
    else header.append(front)
  }
  const start = () => applyKeySpotlight(visiblePolygons)
  const stop = () => {
    if (spotlightLayerIds.join(',') === visiblePolygons.join(',')) restoreKeySpotlight()
  }
  header.addEventListener('mouseenter', start)
  header.addEventListener('focus', start)
  header.addEventListener('mouseleave', stop)
  header.addEventListener('blur', event => {
    if (header.contains(event.relatedTarget as Node | null)) return
    stop()
  })
}

function sectionIsVisible(layerIds: readonly string[]): boolean {
  return layerIds.some(id => layerIsVisible(layerCatalog, id) || (id === MANAGER_LAYER_ID && managersShown()))
}

function bindKeySectionChrome(block: HTMLElement, head: HTMLElement, layerIds: string[], title: string) {
  const visible = sectionIsVisible(layerIds)
  block.classList.toggle('is-hidden', !visible)
  const check = document.createElement('input')
  check.type = 'checkbox'
  check.className = 'map-legend-visible'
  check.checked = visible
  check.title = visible ? `Hide ${title}` : `Show ${title}`
  check.setAttribute('aria-label', visible ? `Hide ${title} on the map` : `Show ${title} on the map`)
  check.addEventListener('click', event => event.stopPropagation())
  check.addEventListener('change', () => {
    restoreKeySpotlight()
    for (const id of layerIds) setCatalogLayerShown(id, check.checked)
    afterCatalogChange()
  })
  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'map-legend-remove'
  remove.textContent = '×'
  remove.title = `Remove ${title} from Key`
  remove.setAttribute('aria-label', `Remove ${title} from Key`)
  remove.addEventListener('click', event => {
    event.preventDefault()
    event.stopPropagation()
    restoreKeySpotlight()
    for (const id of layerIds) dropCatalogLayer(id)
    afterCatalogChange()
  })
  head.prepend(check)
  head.append(remove)
}

function renderLegendSection(section: ReturnType<typeof mapLegendSections>[number]): HTMLElement {
  const block = document.createElement('section')
  block.className = 'map-legend-section'
  const layerIds = legendSectionLayerIds(section)
  const head = document.createElement('div')
  head.className = 'map-legend-head'
  if (section.single && section.entries[0]) {
    const row = document.createElement('p')
    row.className = 'map-legend-title map-legend-single'
    const name = document.createElement('span')
    name.textContent = section.entries[0].label
    const mark = swatchMark(section.entries[0].swatch)
    mark.setAttribute('aria-hidden', 'true')
    row.append(mark, name)
    head.append(row)
    block.append(head)
    bindKeySectionChrome(block, head, layerIds, section.entries[0].label)
    bindPolygonKeySection(block, head, layerIds)
    return block
  }
  const title = document.createElement('p')
  title.className = 'map-legend-title'
  title.textContent = section.title
  head.append(title)
  block.append(head)
  bindKeySectionChrome(block, head, layerIds, section.title)
  bindPolygonKeySection(block, head, layerIds)
  if (section.entries.length) {
    const list = document.createElement('ul')
    if (section.columns > 1) list.className = 'map-legend-grid'
    for (const entry of section.entries) {
      const item = document.createElement('li')
      const name = document.createElement('span')
      name.textContent = entry.label
      const mark = swatchMark(entry.swatch)
      mark.setAttribute('aria-hidden', 'true')
      item.append(mark, name)
      list.append(item)
    }
    block.append(list)
  }
  for (const text of section.notes) {
    const note = document.createElement('p')
    note.className = 'fine'
    note.dataset.legendNote = section.id
    note.textContent = text
    block.append(note)
  }
  return block
}

/** One key on the map. Catalog adds a layer; the Key can hide it without dropping it. */
function syncMapLegend() {
  const wrap = document.getElementById('map-wrap')
  if (!wrap) return
  const sections = mapLegendSections(registry.layers, keyLayersListed())
  let figure = document.getElementById('map-legend')
  if (!sections.length) {
    if (figure instanceof HTMLElement) figure.hidden = true
    return
  }
  if (!(figure instanceof HTMLElement)) {
    figure = document.createElement('figure')
    figure.id = 'map-legend'
    figure.className = 'map-legend'
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = 'Key'
    const body = document.createElement('div')
    body.className = 'map-legend-body'
    body.tabIndex = 0
    body.setAttribute('role', 'region')
    body.setAttribute('aria-label', 'Map key')
    details.append(summary, body)
    figure.append(details)
    details.open = keyStartsOpen(keyPanelOpen)
    details.addEventListener('toggle', () => {
      keyPanelOpen = details.open
    })
    figure.addEventListener('wheel', event => event.stopPropagation())
    figure.addEventListener('pointerdown', event => event.stopPropagation())
    wrap.append(figure)
  }
  figure.hidden = false
  const details = figure.querySelector('details')
  if (details instanceof HTMLDetailsElement && keyPanelOpen == null) details.open = keyStartsOpen(null)
  const body = figure.querySelector('.map-legend-body')
  if (!(body instanceof HTMLElement)) return
  restoreKeySpotlight()
  const scroll = body.scrollTop
  ensurePolygonStack()
  const rank = new Map(orderKeyLayerIds(
    sections.map(section => section.id),
    id => layerStackKind(registry.layers.find(layer => layer.id === id)),
    polygonStack,
  ).map((id, index) => [id, index]))
  const ordered = [...sections].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
  body.replaceChildren(...ordered.map(renderLegendSection))
  body.scrollTop = scroll
  const zoneNote = body.querySelector<HTMLElement>(`[data-legend-note="${HARDINESS_LAYER_ID}"]`)
  if (zoneNote && hardinessNote) zoneNote.textContent = hardinessNote
}

function hardinessChecked(): boolean {
  return layerIsVisible(layerCatalog, HARDINESS_LAYER_ID)
}

function firstDataLayerId(): string | undefined {
  for (const layer of map.getStyle()?.layers || []) {
    if (layer.id.startsWith('basemap-')) continue
    if (layer.type === 'raster') continue
    if (layer.id.startsWith(`${HARDINESS_LAYER_ID}--`)) continue
    return layer.id
  }
  return undefined
}

/** Keep the live LiDAR raster above satellite imagery and beneath parcels, water, and labels. */
function lidarOverlayBeforeId(): string | undefined {
  if (!map) return undefined
  for (const layer of map.getStyle()?.layers || []) {
    if (layer.id.startsWith('basemap-')) continue
    if (layer.id === LIDAR_OVERLAY_LAYER) continue
    if (layer.type === 'raster') continue
    return layer.id
  }
  return undefined
}

let lidarFooterToken = -1

function resetLidarSession() {
  lidarToken += 1
  lidarFooterToken = -1
  const footer = document.getElementById('details-lidar-footer')
  if (footer) {
    footer.replaceChildren()
    footer.hidden = true
  }
}

function syncLidarMenu() {
  const check = document.getElementById('lidar-overlay-check') as HTMLInputElement | null
  const controls = document.getElementById('lidar-overlay-controls')
  const slider = document.getElementById('lidar-overlay-opacity') as HTMLInputElement | null
  const readout = document.getElementById('lidar-overlay-opacity-readout')
  if (check) check.checked = lidarOverlay.active
  if (controls) controls.hidden = !lidarOverlay.active
  for (const chip of document.querySelectorAll<HTMLButtonElement>('#lidar-overlay-controls [data-lidar-style]')) {
    chip.setAttribute('aria-pressed', chip.dataset.lidarStyle === lidarOverlay.style ? 'true' : 'false')
  }
  if (slider) {
    slider.value = String(lidarOverlay.opacity)
    slider.setAttribute('aria-valuetext', `${lidarOverlay.opacity}%`)
  }
  if (readout) readout.textContent = `${lidarOverlay.opacity}%`
}

function setLidarOverlayActive(on: boolean) {
  lidarOverlay = lidarOverlaySetActive(lidarOverlay, on)
  syncLidarOverlay()
  syncLidarMenu()
  syncGroupCount('imagery')
}

function wireLandManagersOverlay() {
  const check = document.getElementById('land-managers-check') as HTMLInputElement | null
  const slider = document.getElementById('land-managers-opacity') as HTMLInputElement | null
  check?.addEventListener('change', () => {
    if (check.checked) addCatalogLayer(MANAGER_LAYER_ID)
    else setCatalogLayerShown(MANAGER_LAYER_ID, false)
    writeHash()
    syncMapLegend()
    syncCatalogButtons()
    syncPresetButtons()
  })
  slider?.addEventListener('input', () => {
    syncManagerRaster()
    writeHash()
  })
  syncManagerOverlayChrome()
}

function wireLidarMenu() {
  const check = document.getElementById('lidar-overlay-check') as HTMLInputElement | null
  const slider = document.getElementById('lidar-overlay-opacity') as HTMLInputElement | null
  check?.addEventListener('change', () => setLidarOverlayActive(Boolean(check.checked)))
  for (const chip of document.querySelectorAll<HTMLButtonElement>('#lidar-overlay-controls [data-lidar-style]')) {
    chip.addEventListener('click', () => {
      const style = chip.dataset.lidarStyle === 'slope' ? 'slope' : 'hillshade'
      lidarOverlay = lidarOverlaySetStyle(lidarOverlay, style)
      syncLidarOverlay()
      syncLidarMenu()
    })
  }
  slider?.addEventListener('input', () => {
    lidarOverlay = lidarOverlaySetOpacity(lidarOverlay, slider.value)
    syncLidarOverlay()
    syncLidarMenu()
  })
  syncLidarMenu()
}

function syncLidarOverlay() {
  if (!map || !mapLive) return
  if (!lidarOverlay.active) {
    if (map.getLayer(LIDAR_OVERLAY_LAYER)) map.removeLayer(LIDAR_OVERLAY_LAYER)
    if (map.getSource(LIDAR_OVERLAY_SOURCE)) map.removeSource(LIDAR_OVERLAY_SOURCE)
    lidarOverlayTilesKey = ''
    return
  }
  const spec = lidarOverlaySourceSpec(lidarOverlay.style)
  const tilesKey = `${lidarOverlay.style}|${spec.tiles}`
  let source = map.getSource(LIDAR_OVERLAY_SOURCE) as maplibregl.RasterTileSource | undefined
  // Hillshade and slope use different tile sizes and max zooms, so rebuild the source on a style switch.
  if (source && lidarOverlayTilesKey !== tilesKey) {
    if (map.getLayer(LIDAR_OVERLAY_LAYER)) map.removeLayer(LIDAR_OVERLAY_LAYER)
    map.removeSource(LIDAR_OVERLAY_SOURCE)
    source = undefined
  }
  if (!source) {
    map.addSource(LIDAR_OVERLAY_SOURCE, {
      type: 'raster',
      tiles: [spec.tiles],
      tileSize: spec.tileSize,
      maxzoom: spec.maxzoom,
      attribution: LIDAR_OVERLAY_ATTRIBUTION,
    })
    lidarOverlayTilesKey = tilesKey
  }
  const opacity = lidarOverlayPaintOpacity(lidarOverlay.opacity)
  const visibility = lidarOverlay.visible ? 'visible' as const : 'none' as const
  if (!map.getLayer(LIDAR_OVERLAY_LAYER)) {
    const layerSpec = {
      id: LIDAR_OVERLAY_LAYER,
      type: 'raster' as const,
      source: LIDAR_OVERLAY_SOURCE,
      layout: { visibility },
      paint: { 'raster-opacity': opacity, 'raster-fade-duration': LIDAR_OVERLAY_FADE_MS },
    }
    const before = lidarOverlayBeforeId()
    if (before) map.addLayer(layerSpec, before)
    else map.addLayer(layerSpec)
  } else {
    map.setLayoutProperty(LIDAR_OVERLAY_LAYER, 'visibility', visibility)
    map.setPaintProperty(LIDAR_OVERLAY_LAYER, 'raster-opacity', opacity)
  }
  raiseLabels(map as never)
}

/** Fetch and draw the zone polygons the first time the toggle is on. */
function mountHardiness(): Promise<boolean> {
  const layer = registry.layers.find(item => item.id === HARDINESS_LAYER_ID)
  if (!layer?.dataPath || !map) return Promise.resolve(false)
  const sourceId = `src-${layer.id}`
  if (map.getSource(sourceId)) return Promise.resolve(true)
  if (!hardinessLoad) {
    hardinessLoad = (async () => {
      try {
        const res = await fetch(layer.dataPath || '', { priority: 'high' })
        if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return false
        const data = await res.json()
        if (!map.getSource(sourceId)) {
          map.addSource(sourceId, {
            type: 'geojson',
            data,
            attribution: layer.attribution,
          })
        }
        const before = firstDataLayerId()
        const visible = hardinessChecked()
        layer.styles.forEach((style, index) => {
          const paintId = `${layer.id}--${index}`
          if (map.getLayer(paintId)) return
          paintOf.set(paintId, layer)
          const spec = {
            id: paintId,
            type: style.type,
            source: sourceId,
            paint: style.paint,
            layout: { ...(style.layout || {}), visibility: visible ? 'visible' : 'none' },
            ...(style.minzoom != null ? { minzoom: style.minzoom } : {}),
            ...(style.maxzoom != null ? { maxzoom: style.maxzoom } : {}),
            ...(style.filter ? { filter: style.filter } : {}),
          }
          if (before) map.addLayer(spec as maplibregl.LayerSpecification, before)
          else map.addLayer(spec as maplibregl.LayerSpecification)
        })
        return true
      } catch {
        hardinessLoad = null
        return false
      }
    })()
  }
  return hardinessLoad
}

function syncHardinessLayer() {
  if (!mapLive) return
  if (!hardinessChecked()) hardinessNote = ''
  syncMapLegend()
  if (!hardinessChecked()) {
    hideZonePopup()
    for (const [paintId, owner] of paintOf) {
      if (owner.id !== HARDINESS_LAYER_ID || !map.getLayer(paintId)) continue
      map.setLayoutProperty(paintId, 'visibility', 'none')
    }
    return
  }
  void mountHardiness().then(ok => {
    if (!ok) {
      hardinessNote = `The zones did not load. ${HARDINESS_DISCLAIMER}`
      const note = document.querySelector<HTMLElement>(`[data-legend-note="${HARDINESS_LAYER_ID}"]`)
      if (note && hardinessChecked()) note.textContent = hardinessNote
      return
    }
    hardinessNote = ''
    const on = hardinessChecked()
    for (const [paintId, owner] of paintOf) {
      if (owner.id !== HARDINESS_LAYER_ID || !map.getLayer(paintId)) continue
      map.setLayoutProperty(paintId, 'visibility', on ? 'visible' : 'none')
    }
    if (on) applyOverlayOpacity(HARDINESS_LAYER_ID, overlayPercent(HARDINESS_LAYER_ID))
    if (!on) hideZonePopup()
  })
}

function hideZonePopup() {
  if (!zonePopupZone) return
  zonePopupZone = null
  landPopup?.remove()
}

function zoneFillAt(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature | null {
  const ids = [...paintOf.keys()].filter(id => {
    return paintOf.get(id)?.id === HARDINESS_LAYER_ID
      && map.getLayer(id)?.type === 'fill'
      && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  if (!ids.length) return null
  return map.queryRenderedFeatures([point.x, point.y], { layers: ids })[0] || null
}

function showZoneHover(point: { x: number; y: number }): boolean {
  if ($('details').classList.contains('open')) {
    hideZonePopup()
    return false
  }
  const hit = zoneFillAt(point)
  const copy = hardinessCopy(hit?.properties?.zone)
  if (!copy || !landPopup) {
    hideZonePopup()
    return false
  }
  const lngLat = map.unproject([point.x, point.y])
  if (zonePopupZone === copy.zone && landPopup.isOpen()) {
    landPopup.setLngLat(lngLat)
    return true
  }
  zonePopupZone = copy.zone
  const host = document.createElement('div')
  const title = document.createElement('p')
  const strong = document.createElement('strong')
  strong.textContent = `Zone ${copy.zone}`
  title.append(strong)
  host.append(title)
  appendRecordRows(host, copy.rows.filter(row => row.label !== 'Zone'))
  const note = document.createElement('p')
  note.className = 'fine'
  note.textContent = copy.disclaimer
  const cite = document.createElement('p')
  cite.className = 'fine'
  cite.textContent = copy.attribution
  host.append(note, cite)
  window.clearTimeout(landPopupTimer)
  landPopup.setDOMContent(host).setLngLat(lngLat)
  if (!landPopup.isOpen()) landPopup.addTo(map)
  return true
}

function renderAbout() {
  fillAbout($('about-layers'), aboutDocument({
    layers: registry.layers,
    states: catalog.states,
    groups: registry.groups,
    namePolicy: registry.namePolicy,
    disputeSources: disputeAboutSources,
  }))
}

function fillStates() {
  const initial = catalog.states.find(item => item.ready) || catalog.states[0]
  if (initial) activeState = initial
}

function syncViewportScopeLabel() {
  const label = document.getElementById('viewport-scope')
  if (!label) return
  const names = currentViewportStates()
    .map(id => catalog.states.find(state => state.id === id)?.name || id)
  if (!names.length) {
    label.textContent = 'National layers only in this view.'
    return
  }
  const focus = activeState?.name || names[0]
  label.textContent = names.length === 1
    ? `${focus} layers in this view.`
    : `${names.join(', ')} in this view. Basin filter follows ${focus}.`
}

async function applyViewportScope(force = false) {
  if (!map) return
  const bounds = currentViewBounds()
  if (!bounds) return
  const nextIds = statesIntersectingViewport(bounds, catalog.states, stateShapes)
  const center = map.getCenter()
  const focusId = focusedStateId({ lng: center.lng, lat: center.lat }, nextIds, catalog.states, stateShapes)
  const focus = focusId ? stateById(catalog, focusId) : undefined
  const statesChanged = force || !sameStateSet(nextIds, viewportStateIds)
  const focusChanged = Boolean(focus && focus.id !== activeState?.id)
  viewportStateIds = nextIds
  if (focus) activeState = focus
  if (focusChanged) {
    const cutoff = document.getElementById('cutoff-year') as HTMLInputElement | null
    if (cutoff) cutoff.value = ''
    await loadAreas()
  }
  if (statesChanged || focusChanged) {
    renderToggles()
    syncCutoffControl()
    applyFilters()
    syncStateBorders()
    syncCountyCoverage()
    void refreshViewportLayers()
  } else {
    syncViewportScopeLabel()
    syncStateBorders()
  }
  writeHash()
}

function scheduleViewportScope() {
  window.clearTimeout(viewportScopeTimer)
  viewportScopeTimer = window.setTimeout(() => { void applyViewportScope() }, 80)
}

async function loadStateShapes() {
  try {
    const res = await fetch('/data/state-borders.geojson')
    if (!res.ok) return
    stateShapes = parseStateShapes(await res.json(), catalog.states.map(state => state.id))
  } catch {
    stateShapes = []
  }
}

function flyToState(state: CatalogState, duration = 900) {
  map.fitBounds(state.bounds, { padding: 24, duration })
}

/** Idaho names are the ones the IDWR district index states in prose, plus the
 *  Snake River stretches published on the Linear Administrative Basins service
 *  description: https://gis.idwr.idaho.gov/hosting/rest/services/Administrative/LinearAdministrativeBasins/FeatureServer
 *  Utah names are the headings on the Division of Water Rights policy pages,
 *  https://waterrights.utah.gov/wrinfo/policy/wrareas/areaNN.asp
 *  Basins with no published name stay a number. No names are invented.
 */
function areaOptionLabel(stateId: string, row: BasinRow): string {
  if (row.kind === 'division') return row.name ? `Division ${row.div} — ${row.name}` : `Division ${row.div}`
  const code = row.b ?? row.id
  const codeText = code == null ? '' : String(code)
  const name = row.name && codeText && codeText !== row.name ? row.name : ''
  if (stateId === 'ID') return name ? `Basin ${codeText} — ${name}` : `Basin ${codeText}`
  if (stateId === 'UT') return name ? `Area ${codeText} — ${name}` : `Area ${codeText}`
  if (name) return `${codeText} — ${name}`
  return row.name || codeText
}

async function loadAreas() {
  const select = $('area') as HTMLSelectElement
  $('area-label').textContent = activeState?.areaLabel || 'Area'
  select.replaceChildren()
  const all = document.createElement('option')
  all.value = ''
  all.textContent = activeState ? `All ${activeState.areaLabel.toLowerCase()}s` : 'All areas'
  select.append(all)
  basinRows = []
  const path = activeState?.areasPath
  if (!path) {
    renderAbout()
    return
  }
  try {
    const res = await fetch(path)
    if (!res.ok) return
    const data = await res.json() as { basins?: BasinRow[]; areas?: BasinRow[]; fetched?: string }
    basinRows = data.areas || data.basins || []
    renderAbout()
    const divisions = basinRows.filter(row => row.kind === 'division')
    const districts = basinRows.filter(row => row.kind === 'district')
    const plain = basinRows.filter(row => row.kind !== 'division' && row.kind !== 'district')
    const addOption = (parent: HTMLElement, row: BasinRow) => {
      const option = document.createElement('option')
      option.value = row.id || String(row.b)
      option.textContent = areaOptionLabel(activeState?.id || '', row)
      parent.append(option)
    }
    if (divisions.length || districts.length) {
      if (divisions.length) {
        const group = document.createElement('optgroup')
        group.label = 'Divisions'
        for (const row of divisions) addOption(group, row)
        select.append(group)
      }
      if (districts.length) {
        const group = document.createElement('optgroup')
        group.label = 'Districts'
        for (const row of districts) addOption(group, row)
        select.append(group)
      }
    } else {
      for (const row of plain) addOption(select, row)
    }
  } catch {
    renderAbout()
  }
}

function applyFilters() {
  const area = selectedArea()
  const gw = (document.getElementById('filter-gw') as HTMLInputElement).checked
  const sw = (document.getElementById('filter-sw') as HTMLInputElement).checked
  const minY = Number((document.getElementById('year-min') as HTMLInputElement).value)
  const maxY = Number((document.getElementById('year-max') as HTMLInputElement).value)
  for (const [paintId, layer] of paintOf) {
    const parts: FilterSpecification[] = []
    const style = layer.styles.find((_item, index) => paintId.endsWith(`--${index}`))
    if (stage2Fixture()) parts.push(['==', ['get', 'layer'], layer.id])
    if (isLandSource(layer.sourceLayer) || layer.sourceLayer === 'canals' || isAccessSource(layer.sourceLayer)) {
      if (style?.filter) parts.push(style.filter)
      map.setFilter(paintId, (parts.length ? ['all', ...parts] : null) as FilterSpecification | null)
      continue
    }
    if (style?.filter) parts.push(style.filter)
    if (layer.id === CURTAILMENT_LAYER_ID) {
      const visible = currentViewportStates()
      if (visible.length === 1) parts.push(['==', ['get', 'st'], visible[0]])
      else if (visible.length) parts.push(['in', ['get', 'st'], ['literal', visible]])
      else parts.push(['==', ['literal', 1], 0])
      if (area?.kind === 'division') {
        parts.push(['any', ['!', ['has', 'div']], ['==', ['get', 'div'], area.n]])
      }
      if (area?.kind === 'district') {
        parts.push(['any', ['!', ['has', 'b']], ['==', ['to-number', ['get', 'b']], area.n], ['==', ['to-string', ['get', 'b']], String(area.n)]])
      }
      if (area?.kind === 'code') parts.push(['any', ['!', ['has', 'b']], ['==', ['to-string', ['get', 'b']], area.code]])
      const filter = (parts.length ? ['all', ...parts] : null) as FilterSpecification | null
      map.setFilter(paintId, filter)
      continue
    }
    if (area?.kind === 'division') parts.push(['==', ['get', 'div'], area.n])
    if (area?.kind === 'district') parts.push(['==', ['get', 'b'], area.n])
    if (area?.kind === 'code') parts.push(['==', ['to-string', ['get', 'b']], area.code])
    if ((layer.id.endsWith('-pods') || layer.id.endsWith('-pou')) && Number.isFinite(minY) && Number.isFinite(maxY)) {
      parts.push(['any', ['!', ['has', 'y']], ['all', ['>=', ['get', 'y'], minY], ['<=', ['get', 'y'], maxY]]])
    }
    if (layer.id.endsWith('-pods')) {
      const ground: FilterSpecification = ['>=', ['index-of', 'GROUND', ['upcase', ['to-string', ['coalesce', ['get', 'src'], '']]]], 0]
      if (gw && !sw) parts.push(ground)
      if (!gw && sw) parts.push(['!', ground])
      if (!gw && !sw) parts.push(['==', ['literal', 1], 0])
    }
    const filter = (parts.length ? ['all', ...parts] : null) as FilterSpecification | null
    map.setFilter(paintId, filter)
  }
  applyJuniorHighlight()
}

function fitState(duration = 0) {
  const bounds = activeState?.bounds
  if (bounds) map.fitBounds(bounds, { padding: 24, duration })
}

function outlineSource(): string | null {
  const layer = registry.layers.find(item => item.state === activeState?.id && isOutlineLayer(item.id))
  if (!layer || !map.getSource(`src-${layer.id}`)) return null
  return `src-${layer.id}`
}

function fitBasin(basin: number | null) {
  const value = (document.getElementById('area') as HTMLSelectElement | null)?.value || ''
  const row = value ? basinRows.find(item => (item.id || String(item.b)) === value) : undefined
  if (row?.bounds) {
    map.fitBounds(row.bounds, { padding: 28, duration: 0 })
    return
  }
  if (basin == null) {
    fitState()
    return
  }
  const source = outlineSource()
  if (!source) return
  const features = map.querySourceFeatures(source, { filter: ['==', ['get', 'b'], basin] })
  if (!features.length) return
  const bounds = new maplibregl.LngLatBounds()
  for (const feature of features) {
    const geom = feature.geometry
    const coords = geom.type === 'Polygon'
      ? geom.coordinates.flat()
      : geom.type === 'MultiPolygon'
        ? geom.coordinates.flat(2)
        : []
    for (const pair of coords) {
      if (pair.length >= 2) bounds.extend([pair[0], pair[1]])
    }
  }
  if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 28, duration: 0 })
}

function pouId(props: Record<string, unknown> | null | undefined): string | null {
  const gid = props?.gid
  if (gid != null && gid !== '') return String(gid)
  const wr = props?.wr
  if (wr == null || wr === '') return null
  return String(wr)
}

function pouSource(): string | null {
  const layer = waterLayer('pou')
  if (!layer || !map.getSource(`src-${layer.id}`)) return null
  return `src-${layer.id}`
}

function setPouFlag(id: string | null, key: 'hover' | 'selected', on: boolean) {
  const source = pouSource()
  if (!id || !source) return
  map.setFeatureState({ source, sourceLayer: 'pou', id }, { [key]: on })
}

function landRef(layer: RegistryLayer, props: Record<string, unknown>, featureId?: unknown): LandRef | null {
  if (!isLandSource(layer.sourceLayer) || !layer.sourceLayer) return null
  // Land tiles store gid as the feature id and do not keep a gid property.
  const raw = featureId ?? props.gid
  if (raw == null || raw === '') return null
  const id = typeof raw === 'number' || typeof raw === 'string' ? raw : String(raw)
  return { source: `src-${layer.id}`, sourceLayer: layer.sourceLayer, id }
}

function sameLand(a: LandRef | null, b: LandRef | null): boolean {
  return !!a && !!b && a.source === b.source && String(a.id) === String(b.id)
}

function setLandFlag(ref: LandRef | null, key: 'hover' | 'selected', on: boolean) {
  const source = ref ? map.getSource(ref.source) : undefined
  if (!ref || !source) return
  const target: maplibregl.FeatureIdentifier = { source: ref.source, id: ref.id }
  if (source.type === 'vector') target.sourceLayer = ref.sourceLayer
  map.setFeatureState(target, { [key]: on })
}

function sameAccess(a: AccessRef | null, b: AccessRef | null): boolean {
  return !!a && !!b && a.source === b.source && String(a.id) === String(b.id)
}

function setAccessFlag(ref: AccessRef | null, on: boolean) {
  const id = accessFeatureId(ref?.id)
  if (!ref || id == null || !map.getSource(ref.source)) return
  map.setFeatureState({ source: ref.source, id }, { hover: on })
}

function clearAccessHover() {
  if (hoveredAccess) setAccessFlag(hoveredAccess, false)
  hoveredAccess = null
}

function clearAccessFeatureState(layerId: string) {
  const source = `src-${layerId}`
  if (map.getSource(source)) map.removeFeatureState({ source })
  if (hoveredAccess?.source === source) hoveredAccess = null
}

function accessRefFromHit(feature: maplibregl.MapGeoJSONFeature): AccessRef | null {
  const layer = paintOf.get(feature.layer.id)
  if (!layer || (layer.sourceLayer !== 'hunt' && layer.sourceLayer !== 'access')) return null
  const id = accessFeatureId(feature.id)
  if (id == null) return null
  return { source: `src-${layer.id}`, id }
}

/** Hover one hunt or access polygon. A missing id is ignored so the whole layer cannot light up. */
function hoverAccessAt(point: { x: number; y: number }): boolean {
  const layers = [...paintOf.keys()].filter(id => {
    const layer = paintOf.get(id)
    if (!layer || (layer.sourceLayer !== 'hunt' && layer.sourceLayer !== 'access')) return false
    if (!map.getLayer(id) || map.getLayoutProperty(id, 'visibility') === 'none') return false
    return map.getLayer(id)?.type === 'fill'
  })
  const hit = layers.length
    ? map.queryRenderedFeatures([point.x, point.y], { layers }).find(feature => feature.layer.type === 'fill')
    : undefined
  const ref = hit ? accessRefFromHit(hit) : null
  if (!sameAccess(ref, hoveredAccess)) {
    if (hoveredAccess) setAccessFlag(hoveredAccess, false)
    hoveredAccess = ref
    if (hoveredAccess) setAccessFlag(hoveredAccess, true)
  }
  return !!ref
}

function appendRecordRows(host: HTMLElement, rows: Array<{ label: string; value: string }>) {
  for (const row of rows) {
    const line = document.createElement('p')
    const label = document.createElement('strong')
    label.textContent = `${row.label}: `
    line.append(label, document.createTextNode(row.value))
    host.append(line)
  }
}

function appendEchoStatusCallout(host: HTMLElement, props: Record<string, unknown>) {
  const status = echoStatus(props)
  const callout = document.createElement('section')
  callout.className = `echo-status echo-status-${status.violation}`
  callout.dataset.field = 'echo-status'
  callout.dataset.violation = status.violation
  callout.style.setProperty('--echo-status', status.color)
  const heading = document.createElement('p')
  heading.className = 'echo-status-label'
  heading.textContent = status.statusLabel
  const why = document.createElement('p')
  why.className = 'echo-status-why'
  why.textContent = status.why
  callout.append(heading, why)
  host.append(callout)
}

function appendTrustLeaseDetails(host: HTMLElement, props: Record<string, unknown>) {
  appendRecordRows(host, trustLeaseDetailRows(props))
  const note = document.createElement('p')
  note.className = 'fine'
  note.textContent = 'Lease and agreement numbers only. No lessee or permittee names are collected. Confirm the lease number, acres, and dates with the state land office before bidding.'
  host.append(note)
  const csv = document.createElement('a')
  csv.href = TRUST_LEASE_CSV_PATH
  csv.download = 'trust_land_leases.csv'
  csv.textContent = 'Download CSV'
  host.append(csv)
}

function hideLandPopupSoon() {
  window.clearTimeout(landPopupTimer)
  landPopupTimer = window.setTimeout(() => {
    if (!overLandPopup) landPopup?.remove()
  }, 250)
}

function showLandPopup(lngLat: maplibregl.LngLatLike, layer: RegistryLayer, props: Record<string, unknown>) {
  if (!landPopup) return
  const host = document.createElement('div')
  const title = document.createElement('p')
  const strong = document.createElement('strong')
  strong.textContent = layer.title
  title.append(strong)
  host.append(title)
  appendRecordRows(host, landRecordRows(layer.sourceLayer, props))
  const cite = document.createElement('p')
  cite.className = 'fine'
  cite.textContent = layer.attribution
  host.append(cite)
  window.clearTimeout(landPopupTimer)
  landPopup.setDOMContent(host).setLngLat(lngLat)
  if (!landPopup.isOpen()) landPopup.addTo(map)
}

function smallestPou(features: maplibregl.MapGeoJSONFeature[]): maplibregl.MapGeoJSONFeature | null {
  const pous = features.filter(feature => isPouLayer(paintOf.get(feature.layer.id)?.id))
  return smallestPouRecord(pous)?.feature || null
}

function pouStateId(feature: { id?: unknown; properties?: Record<string, unknown> | null } | null | undefined): string | null {
  if (!feature) return null
  return pouId(feature.properties) || (feature.id != null && feature.id !== '' ? String(feature.id) : null)
}

function pouHitsAt(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature[] {
  const pouLayerId = waterLayer('pou')?.id
  const pouIds = visiblePaintIds(pouLayerId ? [pouLayerId] : [])
  if (!pouIds.length) return []
  return map.queryRenderedFeatures([point.x, point.y], { layers: pouIds })
}

function noHitFilter(): FilterSpecification {
  return ['==', ['literal', 1], 0]
}

function visiblePaintIds(layerIds: string[]): string[] {
  const want = new Set(layerIds)
  const out: string[] = []
  for (const [paintId, layer] of paintOf) {
    if (!want.has(layer.id) || !map.getLayer(paintId)) continue
    if (map.getLayoutProperty(paintId, 'visibility') === 'none') continue
    out.push(paintId)
  }
  return out
}

function polygonLayersInDrawOrder(): RegistryLayer[] {
  const underlay = (layer: RegistryLayer) => layer.service?.stack === 'under'
  return [
    ...registry.layers.filter(underlay),
    ...registry.layers.filter(layer => layer.sourceLayer === 'plss' && !underlay(layer)),
    ...registry.layers.filter(layer => isLandSource(layer.sourceLayer) && !underlay(layer)),
    ...registry.layers.filter(layer => layer.sourceLayer !== 'plss' && !isLandSource(layer.sourceLayer) && !underlay(layer)),
  ].filter(isPolygonStackLayer)
}

function ensurePolygonStack() {
  if (!registry) return
  if (!polygonStack.length) polygonStack = defaultPolygonStack(polygonLayersInDrawOrder())
  for (const layer of polygonLayersInDrawOrder()) {
    if (!polygonStack.includes(layer.id)) polygonStack.push(layer.id)
  }
}

function activePolygonIds(): string[] {
  ensurePolygonStack()
  return activePolygonStack(polygonStack, legendLayerOn())
}

function stackPaintKind(paintId: string): ReturnType<typeof layerStackKind> {
  const owner = paintOf.get(paintId)
  if (!owner) return 'other'
  const type = map.getLayer(paintId)?.type
  if (type === 'fill') return 'polygon'
  if (type === 'line') return isPolygonStackLayer(owner) ? 'polygon' : 'line'
  if (type === 'circle' || type === 'symbol') return 'point'
  return layerStackKind(owner)
}

function raiseLineLayers() {
  if (!map) return
  const ids = linePaintIdsAbovePolygons([...paintOf.keys()].filter(id => map.getLayer(id)), stackPaintKind)
  for (const id of ids) map.moveLayer(id)
}

function applyPolygonDrawOrder() {
  if (!map) return
  ensurePolygonStack()
  const paintIds = [...paintOf.keys()].filter(id => {
    if (!map.getLayer(id)) return false
    const owner = paintOf.get(id)
    return !!owner && isPolygonStackLayer(owner)
  })
  const ordered = polygonPaintMoveOrder(paintIds, polygonStack, id => paintOf.get(id)?.id)
  for (const id of ordered) map.moveLayer(id)
  raiseLineLayers()
}

function raisePointLayers() {
  applyPolygonDrawOrder()
  const pointPaint = [...paintOf.keys()].filter(id => {
    const owner = paintOf.get(id)?.id
    if (isPointLayer(owner)) return true
    return owner === CURTAILMENT_LAYER_ID && map.getLayer(id)?.type === 'circle'
  })
  const ids = paintStack([
    ...pouLinkLayerIds(),
    'link-casing',
    'link-lines',
    'link-points',
    'link-focus',
    WATER_TRACE_CANAL_LAYER,
    WATER_TRACE_ARROW_LAYER,
    ...pointPaint,
    'transfer-highlight-pod',
    'events-points',
  ])
  for (const id of ids) {
    if (stackRank(id) === 0 || !map.getLayer(id)) continue
    map.moveLayer(id)
  }
  for (const id of [POLYGON_HOVER_FILL, POLYGON_HOVER_LINE, POLYGON_HOVER_VT_FILL, POLYGON_HOVER_VT_LINE]) {
    if (map.getLayer(id)) map.moveLayer(id)
  }
}

function readSpotlightPaint(paintId: string) {
  const type = map.getLayer(paintId)?.type
  return {
    fillOpacity: type === 'fill' ? map.getPaintProperty(paintId, 'fill-opacity') : undefined,
    lineOpacity: type === 'line' ? map.getPaintProperty(paintId, 'line-opacity') : undefined,
    lineWidth: type === 'line' ? map.getPaintProperty(paintId, 'line-width') : undefined,
  }
}

function writeSpotlightPaint(paintId: string, paint: { fillOpacity?: unknown; lineOpacity?: unknown; lineWidth?: unknown }) {
  const type = map.getLayer(paintId)?.type
  try {
    if (type === 'fill' && paint.fillOpacity !== undefined) map.setPaintProperty(paintId, 'fill-opacity', paint.fillOpacity as number)
    if (type === 'line' && paint.lineOpacity !== undefined) map.setPaintProperty(paintId, 'line-opacity', paint.lineOpacity as number)
    if (type === 'line' && paint.lineWidth !== undefined) map.setPaintProperty(paintId, 'line-width', paint.lineWidth as number)
  } catch {
    /* data-driven paint stays as drawn */
  }
}

function restoreKeySpotlight() {
  if (!map || !spotlightSnapshots.length) {
    spotlightLayerIds = []
    spotlightSnapshots = []
    return
  }
  for (const snap of spotlightSnapshots) {
    if (!map.getLayer(snap.paintId)) continue
    writeSpotlightPaint(snap.paintId, restoreSpotlightPaint(snap))
  }
  spotlightLayerIds = []
  spotlightSnapshots = []
}

function applyKeySpotlight(layerIds: readonly string[]) {
  if (!map) return
  restoreKeySpotlight()
  const focus = new Set(layerIds)
  const active = new Set(activePolygonIds())
  const snaps: SpotlightSnapshot[] = []
  for (const [paintId, owner] of paintOf) {
    if (!map.getLayer(paintId) || !active.has(owner.id) || !isPolygonStackLayer(owner)) continue
    if (map.getLayoutProperty(paintId, 'visibility') === 'none') continue
    const original = readSpotlightPaint(paintId)
    snaps.push(snapshotSpotlightPaint(paintId, original))
    writeSpotlightPaint(paintId, spotlightPaintFor(original, focus.has(owner.id) ? 'focus' : 'dim'))
  }
  spotlightLayerIds = [...layerIds]
  spotlightSnapshots = snaps
}

function promoteKeyPolygons(layerIds: readonly string[]) {
  restoreKeySpotlight()
  ensurePolygonStack()
  for (const id of [...layerIds].reverse()) {
    if (polygonStack.includes(id) || registry.layers.some(layer => layer.id === id && isPolygonStackLayer(layer))) {
      polygonStack = promotePolygonLayer(polygonStack, id)
    }
  }
  raisePointLayers()
  syncMapLegend()
}

function hidePolygonHoverReadout() {
  if (polygonHoverReadout) polygonHoverReadout.hidden = true
}

function ensurePolygonHoverReadout(): HTMLElement | null {
  const wrap = document.getElementById('map-wrap')
  if (!wrap) return null
  if (polygonHoverReadout?.isConnected) return polygonHoverReadout
  const chip = document.createElement('div')
  chip.id = 'polygon-hover-readout'
  chip.className = 'polygon-hover-readout'
  chip.hidden = true
  chip.setAttribute('aria-hidden', 'true')
  wrap.append(chip)
  polygonHoverReadout = chip
  return chip
}

function showPolygonHoverReadout(point: { x: number; y: number }, text: string) {
  const chip = ensurePolygonHoverReadout()
  if (!chip || !text) {
    hidePolygonHoverReadout()
    return
  }
  chip.hidden = false
  chip.textContent = text
  const wrap = document.getElementById('map-wrap')
  const width = wrap?.clientWidth || 0
  const height = wrap?.clientHeight || 0
  const left = Math.min(Math.max(8, point.x + 14), Math.max(8, width - chip.offsetWidth - 8))
  const top = Math.min(Math.max(8, point.y + 16), Math.max(8, height - chip.offsetHeight - 8))
  chip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
}

function polygonHoverReadoutAt(hits: maplibregl.MapGeoJSONFeature[]): string {
  const owners = uniquePolygonLayerIds(
    hits.map(hit => hit.layer.id),
    id => paintOf.get(id)?.id,
    id => {
      const layer = registry.layers.find(item => item.id === id)
      return isPolygonStackLayer(layer)
    },
  )
  const topId = topPolygonLayerId(owners, polygonStack)
  if (!topId) return ''
  const layer = registry.layers.find(item => item.id === topId)
  const title = layer ? layerMenuTitle(layer) : topId
  return formatPolygonHoverReadout(title, owners.length)
}

function pouLinkLayerIds(): string[] {
  const ids = ['pou-linked', 'pou-linked-fill']
  for (const layer of registry.layers) {
    if (!isPouLayer(layer.id) || layer.id === 'id-pou') continue
    ids.push(`${layer.id}-linked-fill`, `${layer.id}-linked`)
  }
  return ids.filter(id => map.getLayer(id))
}

function setPouLinkFilter(filter: FilterSpecification) {
  const active = waterLayer('pou')?.id
  for (const id of pouLinkLayerIds()) {
    const mine = active === 'id-pou' ? id.startsWith('pou-linked') : !!active && id.startsWith(`${active}-linked`)
    map.setFilter(id, mine ? filter : noHitFilter())
  }
}

function clearTransferHighlight() {
  selectedTransferId = ''
  const source = map?.getSource('transfer-highlight') as maplibregl.GeoJSONSource | undefined
  source?.setData(emptyCollection())
}

function clearLinks() {
  linkToken += 1
  linkRefresh = null
  const source = map?.getSource('links') as maplibregl.GeoJSONSource | undefined
  source?.setData(EMPTY_LINKS)
  for (const id of pouLinkLayerIds()) map.setFilter(id, noHitFilter())
  clearTransferHighlight()
}

function setLinkData(data: LinkFeatureCollection) {
  const source = map?.getSource('links') as maplibregl.GeoJSONSource | undefined
  source?.setData(data)
}

function writeStorage(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* private mode */ }
}

function emptyCollection(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}

function referencePin(): { lat: number; lng: number } | null {
  const selected = waypointState.waypoints.find(wp => wp.id === selectedWaypointId)
  if (selected) return { lat: selected.lat, lng: selected.lng }
  if (waypointState.waypoints.length === 1) {
    const only = waypointState.waypoints[0]
    return { lat: only.lat, lng: only.lng }
  }
  return null
}

function selectedWaypoint() {
  return waypointState.waypoints.find(wp => wp.id === selectedWaypointId) || null
}

function rememberWaypoints() {
  writeStorage(WAYPOINTS_KEY, saveWaypointState(waypointState))
}

function drawWaypoints() {
  if (!mapLive || !map) return
  syncWaypointMarkers(map, visibleWaypoints(waypointState), selectedWaypointId, waypointMarkers, selectWaypoint)
}

function syncWaypointUi(refill = true) {
  ensureWaypointChoices()
  drawWaypoints()
  const list = document.getElementById('waypoints-list')
  if (list) {
    const empty = waypointState.waypoints.length
      ? 'No waypoints in this category.'
      : 'No waypoints yet. Pin the map center or drop a pin.'
    renderWaypointList(list, filteredWaypoints(waypointState), selectedWaypointId, empty)
  }
  const show = document.getElementById('waypoints-show') as HTMLInputElement | null
  if (show) show.checked = waypointState.showPins
  const filter = document.getElementById('waypoints-filter') as HTMLSelectElement | null
  if (filter && filter.value !== waypointState.categoryFilter) filter.value = waypointState.categoryFilter
  const count = waypointState.waypoints.length
  const open = document.getElementById('waypoints-open')
  const drawer = document.getElementById('waypoints-drawer')
  if (open) {
    open.textContent = count ? `Waypoints (${count})` : 'Waypoints'
    open.setAttribute('aria-expanded', drawer && !drawer.hidden ? 'true' : 'false')
  }
  const headerCount = document.getElementById('waypoints-count')
  if (headerCount) headerCount.textContent = count ? `(${count})` : ''
  syncFieldToolsBadge(document, count)
  const note = document.getElementById('pin-note')
  if (note) {
    note.hidden = count === 0
    const filterLabel = waypointState.categoryFilter === 'all' ? '' : ` · ${categoryDef(waypointState.categoryFilter).label}`
    const hidden = waypointState.showPins ? '' : ' · hidden on the map'
    note.textContent = count ? `${count} waypoint${count === 1 ? '' : 's'}${filterLabel}${hidden}` : ''
  }
  const drop = document.getElementById('pin-drop')
  if (drop) drop.setAttribute('aria-pressed', dropPinArmed ? 'true' : 'false')
  if (refill) syncWaypointForm()
  else updateWaypointMeta()
}

function persistWaypoints(refill = true) {
  rememberWaypoints()
  syncWaypointUi(refill)
}

function setDropMode(armed: boolean) {
  dropPinArmed = armed
  const button = document.getElementById('pin-drop')
  if (button) button.setAttribute('aria-pressed', armed ? 'true' : 'false')
  if (mapLive && map) map.getCanvas().style.cursor = armed ? 'crosshair' : ''
}

function openFieldToolsDock() {
  closeOfflineDrawer()
  setFieldToolsDockOpen(document, true)
}

function closeFieldToolsDock() {
  setFieldToolsDockOpen(document, false)
}

function openWaypointDrawer() {
  const drawer = document.getElementById('waypoints-drawer')
  if (!drawer) return
  openFieldToolsDock()
}

function closeWaypointDrawer() {
  closeFieldToolsDock()
}

function selectWaypoint(id: string) {
  if (!waypointState.waypoints.some(wp => wp.id === id)) return
  selectedWaypointId = id
  formWaypointId = null
  openWaypointDrawer()
  syncWaypointUi(true)
}

function addWaypointAt(lat: number, lng: number) {
  const nowMs = Date.now()
  if (nowMs - lastDrop.at < 800 && Math.abs(lat - lastDrop.lat) < 1e-5 && Math.abs(lng - lastDrop.lng) < 1e-5) return
  const created = createWaypoint({
    lat,
    lng,
    title: nextWaypointTitle(waypointState.waypoints),
    category: 'custom',
  })
  if (!created) return
  lastDrop = { at: nowMs, lat: created.lat, lng: created.lng }
  waypointState = insertWaypoint(waypointState, created)
  selectedWaypointId = created.id
  formWaypointId = null
  openWaypointDrawer()
  persistWaypoints(true)
}

function pinMapCenter() {
  if (!map) return
  const center = map.getCenter()
  addWaypointAt(center.lat, center.lng)
}

function syncSavePinButton() {
  const button = document.getElementById('save-pin') as HTMLButtonElement | null
  if (!button) return
  const showing = !!openSpot
  button.hidden = !showing
  if (!showing) {
    button.textContent = 'Save pin'
    button.classList.remove('is-saved')
    button.disabled = false
    return
  }
  if (tempClickPin?.savedId) {
    button.textContent = TEMP_CLICK_PIN_SAVED
    button.classList.add('is-saved')
    button.disabled = true
    return
  }
  button.textContent = 'Save pin'
  button.classList.remove('is-saved')
  button.disabled = false
}

function clearTempClickPinMarker() {
  tempClickPin = clearTempClickPin(tempClickPin)
  if (tempClickMarker) {
    tempClickMarker.remove()
    tempClickMarker = null
  }
  syncSavePinButton()
}

function drawTempClickPin() {
  if (!tempClickPin || tempClickPin.savedId || !mapLive || !map) {
    if (tempClickMarker) {
      tempClickMarker.remove()
      tempClickMarker = null
    }
    return
  }
  if (!tempClickMarker) {
    tempClickMarker = new maplibregl.Marker({ element: tempClickPinElement(), anchor: 'bottom' })
    tempClickMarker.setLngLat([tempClickPin.lng, tempClickPin.lat]).addTo(map)
  } else {
    tempClickMarker.setLngLat([tempClickPin.lng, tempClickPin.lat])
  }
}

function dropTempClickPin(lat: number, lng: number) {
  tempClickPin = placeTempClickPin(lat, lng)
  drawTempClickPin()
  syncSavePinButton()
}

function spotNameHint(heading: string): string | null {
  const host = document.getElementById('details-content')
  if (!host) return null
  for (const title of host.querySelectorAll('h3.spot-group')) {
    if (title.textContent !== heading) continue
    const row = title.nextElementSibling
    const label = row?.querySelector('strong')?.textContent?.trim()
    if (label) return label
  }
  return null
}

function saveTempClickPin() {
  if (!openSpot || !tempClickPin || tempClickPin.savedId) return
  const title = defaultTempPinTitle({
    lat: tempClickPin.lat,
    lng: tempClickPin.lng,
    owner: lastDossier?.owner || spotNameHint('Parcel'),
    road: spotNameHint('Road or trail'),
    place: lastDossier?.manager || spotNameHint('Land manager') || lastDossier?.place,
  })
  const created = createWaypoint({
    lat: tempClickPin.lat,
    lng: tempClickPin.lng,
    title,
    notes: lastDossier?.place ? `Saved from What's here · ${lastDossier.place}` : "Saved from What's here",
    category: 'custom',
    color: '#f59e0b',
  })
  if (!created) return
  waypointState = insertWaypoint(waypointState, created)
  if (!waypointState.showPins) waypointState = withShowPins(waypointState, true)
  selectedWaypointId = created.id
  formWaypointId = null
  tempClickPin = markTempClickPinSaved(tempClickPin, created.id)
  openFieldToolsDock()
  openWaypointDrawer()
  persistWaypoints(true)
  drawTempClickPin()
  syncSavePinButton()
  setWaypointStatus(TEMP_CLICK_PIN_SAVED)
}

function ensureWaypointChoices() {
  const category = document.getElementById('waypoint-category') as HTMLSelectElement | null
  const filter = document.getElementById('waypoints-filter') as HTMLSelectElement | null
  const swatches = document.getElementById('waypoint-swatches')
  if (category && !category.options.length) {
    for (const item of WAYPOINT_CATEGORIES) {
      const option = document.createElement('option')
      option.value = item.id
      option.textContent = item.label
      category.append(option)
    }
  }
  if (filter && filter.options.length < 2) {
    filter.replaceChildren()
    const all = document.createElement('option')
    all.value = 'all'
    all.textContent = 'All categories'
    filter.append(all)
    for (const item of WAYPOINT_CATEGORIES) {
      const option = document.createElement('option')
      option.value = item.id
      option.textContent = item.label
      filter.append(option)
    }
  }
  if (swatches && !swatches.childElementCount) {
    for (const item of WAYPOINT_CATEGORIES) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'waypoint-swatch'
      button.style.background = item.color
      button.dataset.color = item.color
      button.title = item.label
      button.setAttribute('aria-label', `${item.label} color`)
      swatches.append(button)
    }
  }
}

function paintSwatchPressed(color: string) {
  const normalized = normalizeColor(color, color).toLowerCase()
  document.querySelectorAll<HTMLButtonElement>('#waypoint-swatches .waypoint-swatch').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.color?.toLowerCase() === normalized ? 'true' : 'false')
  })
}

function updateWaypointMeta() {
  const wp = selectedWaypoint()
  const meta = document.getElementById('waypoint-meta')
  const coords = document.getElementById('waypoint-coords')
  const google = document.getElementById('waypoint-google') as HTMLAnchorElement | null
  const apple = document.getElementById('waypoint-apple') as HTMLAnchorElement | null
  const icon = document.getElementById('waypoint-icon')
  if (!wp || !meta || !coords || !google || !apple) return
  coords.textContent = formatCoords(wp.lat, wp.lng)
  const created = formatTimestamp(wp.createdAt)
  const updated = formatTimestamp(wp.updatedAt)
  meta.textContent = created === updated || !updated ? `Created ${created}` : `Created ${created} · Updated ${updated}`
  google.href = googleMapsUrl(wp.lat, wp.lng)
  apple.href = appleMapsUrl(wp.lat, wp.lng, wp.title)
  if (icon) icon.innerHTML = waypointPinSvg(wp.category, wp.color, true)
}

function syncWaypointForm() {
  ensureWaypointChoices()
  const form = document.getElementById('waypoint-form')
  if (!form) return
  const wp = selectedWaypoint()
  if (!wp) {
    form.hidden = true
    formWaypointId = null
    return
  }
  form.hidden = false
  const title = document.getElementById('waypoint-title') as HTMLInputElement
  const notes = document.getElementById('waypoint-notes') as HTMLTextAreaElement
  const category = document.getElementById('waypoint-category') as HTMLSelectElement
  const color = document.getElementById('waypoint-color') as HTMLInputElement
  const typing = form.contains(document.activeElement) && formWaypointId === wp.id
  if (!typing) {
    title.value = wp.title
    notes.value = wp.notes
    category.value = wp.category
    color.value = normalizeColor(wp.color, categoryDef(wp.category).color)
    formWaypointId = wp.id
  }
  updateWaypointMeta()
  paintSwatchPressed(wp.color)
}

function onWaypointFormInput(event: Event) {
  const current = selectedWaypoint()
  if (!current) return
  const title = document.getElementById('waypoint-title') as HTMLInputElement
  const notes = document.getElementById('waypoint-notes') as HTMLTextAreaElement
  const categorySelect = document.getElementById('waypoint-category') as HTMLSelectElement
  const colorInput = document.getElementById('waypoint-color') as HTMLInputElement
  const category = isCategory(categorySelect.value) ? categorySelect.value : current.category
  let color = colorInput.value
  if (event.target === categorySelect) {
    const previous = categoryDef(current.category).color
    const next = categoryDef(category).color
    if (normalizeColor(current.color, previous) === previous) {
      color = next
      colorInput.value = next
    }
  }
  waypointState = updateWaypoint(waypointState, current.id, {
    title: title.value,
    notes: notes.value,
    category,
    color,
  })
  persistWaypoints(false)
  paintSwatchPressed(color)
}

function setWaypointStatus(message: string) {
  const status = document.getElementById('waypoints-status')
  if (status) status.textContent = message
}

function downloadText(filename: string, mime: string, body: string) {
  const blob = new Blob([body], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function exportWaypointFile(kind: 'gpx' | 'geojson') {
  const rows = filteredWaypoints(waypointState)
  const suffix = waypointState.categoryFilter === 'all' ? '' : `-${waypointState.categoryFilter}`
  if (kind === 'gpx') downloadText(`land-records-waypoints${suffix}.gpx`, 'application/gpx+xml', waypointsToGpx(rows))
  else downloadText(`land-records-waypoints${suffix}.geojson`, 'application/geo+json', JSON.stringify(waypointsToGeoJSON(rows), null, 2))
  setWaypointStatus(`Exported ${rows.length} waypoint${rows.length === 1 ? '' : 's'}.`)
}

async function importWaypointFile(file: File) {
  try {
    const text = await file.text()
    const result = importWaypoints(text, file.name, waypointState.waypoints)
    waypointState = mergeImported(waypointState, result)
    if (result.added[0]) {
      selectedWaypointId = result.added[0].id
      formWaypointId = null
    }
    openWaypointDrawer()
    persistWaypoints(true)
    setWaypointStatus(importSummary(result))
  } catch {
    setWaypointStatus('Could not read that file.')
  }
}

function clearTouchDrop() {
  window.clearTimeout(touchDropTimer)
  touchDropTimer = 0
  touchDropPoint = null
}

function wireMapWaypointGestures() {
  // Right-button drag is the camera (rotate and pitch). It never drops a pin.
  // A one-finger long press on touch screens still does, via the timer below.
  suppressCanvasContextMenu(map.getCanvas())
  map.on('touchstart', (event) => {
    if (event.originalEvent.touches.length !== 1) {
      clearTouchDrop()
      return
    }
    touchDropPoint = { x: event.point.x, y: event.point.y, lat: event.lngLat.lat, lng: event.lngLat.lng }
    window.clearTimeout(touchDropTimer)
    touchDropTimer = window.setTimeout(() => {
      const point = touchDropPoint
      touchDropPoint = null
      if (!point) return
      suppressMapClickUntil = Date.now() + 800
      addWaypointAt(point.lat, point.lng)
    }, 550)
  })
  map.on('touchmove', (event) => {
    if (!touchDropPoint) return
    const dx = event.point.x - touchDropPoint.x
    const dy = event.point.y - touchDropPoint.y
    if (dx * dx + dy * dy > 144) clearTouchDrop()
  })
  map.on('touchend', () => {
    window.clearTimeout(touchDropTimer)
    touchDropTimer = 0
  })
  map.on('touchcancel', () => clearTouchDrop())
}

function wireWaypointEvents() {
  ensureWaypointChoices()
  $('pin-place').addEventListener('click', () => pinMapCenter())
  $('pin-drop').addEventListener('click', () => setDropMode(!dropPinArmed))
  $('field-tools-toggle').addEventListener('click', () => openFieldToolsDock())
  $('field-tools-close').addEventListener('click', () => closeFieldToolsDock())
  $('waypoints-open').addEventListener('click', () => {
    const drawer = $('waypoints-drawer')
    if (drawer.hidden || !isFieldToolsDockOpen()) openWaypointDrawer()
    else drawer.scrollIntoView({ block: 'nearest' })
  })
  $('waypoints-show').addEventListener('change', () => {
    waypointState = withShowPins(waypointState, ($('waypoints-show') as HTMLInputElement).checked)
    persistWaypoints(false)
  })
  $('waypoints-filter').addEventListener('change', () => {
    waypointState = withCategoryFilter(waypointState, ($('waypoints-filter') as HTMLSelectElement).value)
    persistWaypoints(false)
  })
  $('waypoints-export-gpx').addEventListener('click', () => exportWaypointFile('gpx'))
  $('waypoints-export-geojson').addEventListener('click', () => exportWaypointFile('geojson'))
  $('waypoints-import').addEventListener('change', () => {
    const input = $('waypoints-import') as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file) void importWaypointFile(file)
  })
  $('waypoints-list').addEventListener('click', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const row = target.closest<HTMLElement>('[data-id]')
    const id = row?.dataset.id
    if (!id) return
    const action = target.closest<HTMLElement>('[data-action]')?.dataset.action
    if (action === 'delete') {
      waypointState = deleteWaypoint(waypointState, id)
      if (selectedWaypointId === id) {
        selectedWaypointId = null
        formWaypointId = null
      }
      persistWaypoints(true)
      setWaypointStatus('Waypoint deleted.')
      return
    }
    if (action === 'fly') {
      const wp = waypointState.waypoints.find(item => item.id === id)
      if (!wp || !map) return
      selectWaypoint(id)
      map.flyTo({ center: [wp.lng, wp.lat], zoom: Math.max(map.getZoom(), 14) })
      return
    }
    selectWaypoint(id)
  })
  const form = $('waypoint-form')
  form.addEventListener('submit', (event) => event.preventDefault())
  form.addEventListener('input', onWaypointFormInput)
  form.addEventListener('change', onWaypointFormInput)
  form.addEventListener('focusout', (event) => {
    const next = event.relatedTarget
    if (next instanceof Node && form.contains(next)) return
    formWaypointId = null
    syncWaypointForm()
  })
  $('waypoint-swatches').addEventListener('click', (event) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const color = target.closest<HTMLButtonElement>('.waypoint-swatch')?.dataset.color
    if (!color || !selectedWaypointId) return
    const input = $('waypoint-color') as HTMLInputElement
    input.value = color
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  $('waypoint-color-reset').addEventListener('click', () => {
    const wp = selectedWaypoint()
    if (!wp) return
    const input = $('waypoint-color') as HTMLInputElement
    input.value = categoryDef(wp.category).color
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  $('waypoint-copy').addEventListener('click', () => {
    const wp = selectedWaypoint()
    if (!wp) return
    void copyText($('waypoint-copy') as HTMLButtonElement, formatCoords(wp.lat, wp.lng))
  })
  $('waypoint-fly').addEventListener('click', () => {
    const wp = selectedWaypoint()
    if (!wp || !map) return
    map.flyTo({ center: [wp.lng, wp.lat], zoom: Math.max(map.getZoom(), 14) })
  })
  $('waypoint-delete').addEventListener('click', () => {
    if (!selectedWaypointId) return
    waypointState = deleteWaypoint(waypointState, selectedWaypointId)
    selectedWaypointId = null
    formWaypointId = null
    persistWaypoints(true)
    setWaypointStatus('Waypoint deleted.')
  })
}

function drawHuc(polygon: { type: 'Polygon'; coordinates: number[][][] } | null) {
  const source = map?.getSource('stage-huc') as maplibregl.GeoJSONSource | undefined
  source?.setData(polygon
    ? { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: polygon, properties: {} }] }
    : emptyCollection())
}

async function fetchHucAt(lng: number, lat: number): Promise<{ record: HucRecord; polygon: { type: 'Polygon'; coordinates: number[][][] } | null } | null> {
  try {
    const res = await fetch(hucQueryUrl(lng, lat), { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    const json = await res.json()
    const record = hucFeatures(json)[0]
    if (!record) return null
    return { record, polygon: hucPolygon(json) }
  } catch {
    return null
  }
}

async function chainFrom(start: HucRecord): Promise<string[]> {
  const known = new Map<string, string>([[start.code, start.downstream]])
  let cursor = start.downstream
  for (let step = 0; step < 12 && cursor; step += 1) {
    if (known.has(cursor)) break
    try {
      const res = await fetch(hucByCodeUrl(cursor), { signal: AbortSignal.timeout(8000) })
      if (!res.ok) break
      const next = hucFeatures(await res.json())[0]
      known.set(cursor, next?.downstream || '')
      cursor = next?.downstream || ''
    } catch {
      break
    }
  }
  return walkDownstream(start.code, code => known.get(code) || null)
}

const waterTiles = new Map<string, TileMemory>()
const waterSignatures = new Map<string, string>()
const gaugeMemory = new Map<string, GeoJSON.Feature>()
let waterTimer = 0
let waterAbort: AbortController | null = null

function waterMemory(id: string): TileMemory {
  let memory = waterTiles.get(id)
  if (!memory) {
    memory = new TileMemory()
    waterTiles.set(id, memory)
  }
  return memory
}

function persistedMinZoom(layer: RegistryLayer): number {
  return fetchMinZoom(layer.styles.map(style => style.minzoom), layer.service?.minzoom)
}

function persistedWaterOn(layerId: string): boolean {
  const layer = registry.layers.find(item => item.id === layerId)
  if (!layer || !layerPublished(layer) || !layerInViewport(layer.state)) return false
  return layerIsVisible(layerCatalog, layerId)
}

function paintWater(layerId: string, features: GeoJSON.Feature[]) {
  const source = map?.getSource(`src-${layerId}`) as maplibregl.GeoJSONSource | undefined
  if (!source) return
  const previous = waterSignatures.get(layerId) || ''
  if (!shouldPaint(previous, features)) return
  waterSignatures.set(layerId, featureSignature(features))
  source.setData({ type: 'FeatureCollection', features })
  if (layerId === 'nhd-canals' && waterTraceKind) rebuildWaterTrace()
}

function syncCanalNames(on: boolean) {
  if (!map?.getLayer('canal-names')) return
  const show = on && map.getZoom() >= 13
  const visibility = map.getLayoutProperty('canal-names', 'visibility')
  const next = show ? 'visible' : 'none'
  if (visibility !== next) map.setLayoutProperty('canal-names', 'visibility', next)
  if (show || visibility === 'visible') refreshCanalStructureLabels(show)
}

function schedulePersistedWater() {
  if (stage2Fixture()) return
  window.clearTimeout(waterTimer)
  waterTimer = window.setTimeout(() => { void refreshPersistedWater() }, 180)
}

async function fillWaterTiles(
  layerId: string,
  zoom: number,
  signal: AbortSignal,
  load: (tile: GridTile, request: AbortSignal) => Promise<{ ok: boolean; features: GeoJSON.Feature[]; exceeded: boolean }>,
) {
  const layer = registry.layers.find(item => item.id === layerId)
  const bounds = currentViewBounds()
  if (!layer || !bounds || !map) return
  const memory = waterMemory(layerId)
  const plan = waterRefreshPlan({
    zoom,
    minZoom: persistedMinZoom(layer),
    enabled: true,
    bounds,
    tileDegrees: WATER_TILE_DEGREES,
    bufferTiles: WATER_TILE_BUFFER,
    memory,
  })
  paintWater(layerId, plan.show as GeoJSON.Feature[])
  const queue = plan.fetch.slice(0, WATER_TILE_BUDGET)
  let started = 0
  async function worker() {
    while (!signal.aborted) {
      if (started >= WATER_TILE_BUDGET) return
      const tile = queue.shift()
      if (!tile) return
      if (!memory.begin(tile)) continue
      started += 1
      try {
        const request = AbortSignal.any([signal, AbortSignal.timeout(12000)])
        const result = await load(tile, request)
        if (!result.ok) continue
        if (result.exceeded && tileDepth(tile.key) < TILE_SPLIT_DEPTH) {
          const children = quadrants(tile)
          memory.storeSplit(tile, children)
          queue.unshift(...children)
        } else {
          memory.storeReady(tile, result.features)
          const view = currentViewBounds()
          if (view) {
            paintWater(layerId, memory.featuresInView(view, WATER_TILE_DEGREES, WATER_TILE_BUFFER) as GeoJSON.Feature[])
          }
        }
      } catch {
        /* keep features already on the map */
      } finally {
        memory.finish(tile.key)
      }
    }
  }
  const workers = Math.min(4, queue.length)
  if (workers) await Promise.all(Array.from({ length: workers }, () => worker()))
}

async function loadHydroTile(layerNumber: 3 | 9, tile: GridTile, signal: AbortSignal) {
  const res = await fetch(hydroTileQueryUrl(layerNumber, tile.west, tile.south, tile.east, tile.north), { signal })
  if (!res.ok) return { ok: false, features: [], exceeded: false }
  const payload = await res.json()
  if (esriFailed(payload)) return { ok: false, features: [], exceeded: false }
  const parsed = hydroTileFeatures(payload)
  return { ok: true, features: parsed.features as GeoJSON.Feature[], exceeded: parsed.exceeded }
}

async function loadCanalTile(tile: GridTile, signal: AbortSignal) {
  const res = await fetch(
    canalQueryUrl(tile.west, tile.south, tile.east, tile.north, canalOffsetDegrees(map?.getZoom() ?? 12)),
    { signal },
  )
  if (!res.ok) return { ok: false, features: [], exceeded: false }
  const payload = await res.json()
  if (esriFailed(payload)) return { ok: false, features: [], exceeded: false }
  return {
    ok: true,
    features: canalsFromEsri(payload).features,
    exceeded: esriExceeded(payload),
  }
}

async function loadSpringTile(tile: GridTile, signal: AbortSignal) {
  const res = await fetch(springQueryUrl(tile.west, tile.south, tile.east, tile.north), { signal })
  if (!res.ok) return { ok: false, features: [], exceeded: false }
  const payload = await res.json()
  if (esriFailed(payload)) return { ok: false, features: [], exceeded: false }
  const parsed = springsFromEsri(payload)
  return { ok: true, features: parsed.features as GeoJSON.Feature[], exceeded: parsed.exceeded }
}

async function fillGauges(signal: AbortSignal) {
  const layer = registry.layers.find(item => item.id === GAUGE_LAYER_ID)
  const bounds = currentViewBounds()
  if (!layer || !bounds || !map) return
  paintWater(GAUGE_LAYER_ID, [...gaugeMemory.values()])
  if (map.getZoom() < persistedMinZoom(layer)) return
  const box = bounds
  try {
    const res = await fetch(activeStreamSitesUrl(box.west, box.south, box.east, box.north), {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    })
    if (!res.ok || signal.aborted) return
    const sites = parseActiveStreamSites(await res.text())
    if (signal.aborted) return
    for (const feature of gaugeCollection(sites).features) gaugeMemory.set(featureIdentity(feature), feature)
    paintWater(GAUGE_LAYER_ID, [...gaugeMemory.values()])
  } catch {
    /* keep gauges already loaded */
  }
}

async function refreshPersistedWater() {
  if (stage2Fixture() || !map) return
  waterAbort?.abort()
  const controller = new AbortController()
  waterAbort = controller
  const signal = controller.signal
  const zoom = map.getZoom()
  const jobs: Promise<void>[] = []
  if (persistedWaterOn('nhd-streams')) {
    jobs.push(fillWaterTiles('nhd-streams', zoom, signal, (tile, request) => loadHydroTile(3, tile, request)))
  }
  if (persistedWaterOn('nhd-waterbodies')) {
    jobs.push(fillWaterTiles('nhd-waterbodies', zoom, signal, (tile, request) => loadHydroTile(9, tile, request)))
  }
  if (persistedWaterOn('nhd-canals')) {
    jobs.push(fillWaterTiles('nhd-canals', zoom, signal, loadCanalTile))
  }
  if (persistedWaterOn(String(SPRING_LAYER_ID))) {
    jobs.push(fillWaterTiles(String(SPRING_LAYER_ID), zoom, signal, loadSpringTile))
  }
  syncCanalNames(persistedWaterOn('nhd-canals'))
  if (persistedWaterOn(GAUGE_LAYER_ID)) jobs.push(fillGauges(signal))
  await Promise.all(jobs)
  if (!signal.aborted) syncCanalNames(persistedWaterOn('nhd-canals'))
}

let snotelStationCache: SnotelStation[] | null = null
let droughtCache: GeoJSON.FeatureCollection | null = null

function fieldLayerOn(layerId: string): boolean {
  if (layerId === MANAGER_LAYER_ID) return managersShown()
  return layerIsVisible(layerCatalog, layerId)
}

async function refreshNortheast(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer) || !layerInViewport(layer.state)) {
    source.setData(emptyCollection())
    return
  }
  const dataset = layer.service?.dataset || ''
  const url = northeastQueryUrl(dataset, { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north })
  if (!url) {
    source.setData(emptyCollection())
    return
  }
  try {
    const res = await fetch(url, { signal })
    if (!res.ok || signal.aborted) return
    source.setData({
      type: 'FeatureCollection',
      features: northeastFeatures(dataset, await res.json()),
    } as unknown as GeoJSON.FeatureCollection)
  } catch {
    /* keep the last view */
  }
}

async function refreshInfraOrZoning(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer)) {
    source.setData(emptyCollection())
    return
  }
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const zoom = map.getZoom()
  try {
    if (layer.service?.dataset === 'zoning') {
      const feeds = feedsInView(box)
      if (!feeds.length) {
        source.setData(emptyCollection())
        return
      }
      const pages = await Promise.all(feeds.map(async feed => {
        const res = await fetch(zoningViewUrl(feed, box, zoom), { signal })
        if (!res.ok) return []
        return zoningFeatures(feed, await res.json())
      }))
      if (signal.aborted) return
      source.setData({ type: 'FeatureCollection', features: pages.flat() } as unknown as GeoJSON.FeatureCollection)
      return
    }
    const dataset = layer.service?.dataset || ''
    const url = infraQueryUrl(dataset, box, zoom)
    if (!url) {
      source.setData(emptyCollection())
      return
    }
    const res = await fetch(url, { signal })
    if (!res.ok || signal.aborted) return
    source.setData({
      type: 'FeatureCollection',
      features: infraFeatures(dataset, await res.json()),
    } as unknown as GeoJSON.FeatureCollection)
  } catch {
    /* keep the last view */
  }
}

async function refreshNationalOverlay(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer)) {
    source.setData(emptyCollection())
    return
  }
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const dataset = layer.service?.dataset || ''
  const urls = nationalQueryUrls(dataset, box)
  if (!urls.length) {
    source.setData(emptyCollection())
    return
  }
  try {
    const pages = await Promise.all(urls.map(async url => {
      const res = await fetch(url, { signal })
      if (!res.ok) return []
      return nationalFeatures(dataset, await res.json())
    }))
    if (signal.aborted) return
    source.setData({ type: 'FeatureCollection', features: pages.flat() } as unknown as GeoJSON.FeatureCollection)
  } catch {
    /* keep the last view */
  }
}

async function refreshEpaOverlay(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer)) {
    source.setData(emptyCollection())
    return
  }
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const dataset = layer.service?.dataset || ''
  const urls = epaQueryUrls(dataset, box)
  if (!urls.length) {
    source.setData(emptyCollection())
    return
  }
  try {
    const pages = await Promise.all(urls.map(async url => {
      const res = await fetch(url, { signal })
      if (!res.ok) return []
      return epaFeatures(dataset, await res.json())
    }))
    if (signal.aborted) return
    source.setData({ type: 'FeatureCollection', features: pages.flat() } as unknown as GeoJSON.FeatureCollection)
  } catch {
    /* keep the last view */
  }
}

async function refreshProMapLayers(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer)) {
    source.setData(emptyCollection())
    return
  }
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const dataset = layer.service?.dataset || ''
  const url = proMapQueryUrl(dataset, box, map.getZoom())
  if (!url) {
    source.setData(emptyCollection())
    return
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, { signal })
      if (signal.aborted) return
      if (!res.ok) continue
      const payload = await res.json()
      if (signal.aborted) return
      if (payload && typeof payload === 'object' && (payload as { error?: unknown }).error) continue
      source.setData({
        type: 'FeatureCollection',
        features: proMapFeatures(dataset, payload, box),
      } as unknown as GeoJSON.FeatureCollection)
      return
    } catch {
      if (signal.aborted) return
    }
  }
}

async function refreshWave2Layers(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer)) {
    source.setData(emptyCollection())
    return
  }
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const dataset = layer.service?.dataset || ''
  const url = wave2QueryUrl(dataset, box, map.getZoom())
  if (!url) {
    source.setData(emptyCollection())
    return
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, { signal })
      if (signal.aborted) return
      if (!res.ok) continue
      const payload = await res.json()
      if (signal.aborted) return
      if (payload && typeof payload === 'object' && (payload as { error?: unknown }).error) continue
      source.setData({
        type: 'FeatureCollection',
        features: wave2Features(dataset, payload, box),
      } as unknown as GeoJSON.FeatureCollection)
      return
    } catch {
      if (signal.aborted) return
    }
  }
}

async function refreshNaturalResources(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer)) {
    source.setData(emptyCollection())
    return
  }
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const dataset = layer.service?.dataset || ''
  const url = naturalResourceQueryUrl(dataset, box, map.getZoom())
  if (!url) {
    source.setData(emptyCollection())
    return
  }
  // Agency servers drop a request now and then. One retry, otherwise the last view stays.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, { signal })
      if (signal.aborted) return
      if (!res.ok) continue
      const payload = await res.json()
      if (signal.aborted) return
      if (payload && typeof payload === 'object' && (payload as { error?: unknown }).error) continue
      source.setData({
        type: 'FeatureCollection',
        features: naturalResourceFeatures(dataset, payload),
      } as unknown as GeoJSON.FeatureCollection)
      return
    } catch {
      if (signal.aborted) return
    }
  }
}

async function refreshFieldViewport(layer: RegistryLayer, signal: AbortSignal) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map) return
  if (!fieldLayerOn(layer.id) || map.getZoom() < persistedMinZoom(layer)) {
    source.setData(emptyCollection())
    return
  }
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const year = new Date().getFullYear()
  const zoom = map.getZoom()
  try {
    if (layer.service?.dataset === 'fires') {
      const [historic, current, incidents] = await Promise.all([
        fetch(historicFireQueryUrl(box, zoom, year), { signal }).then(res => res.ok ? res.json() : null),
        fetch(currentPerimeterQueryUrl(box, zoom), { signal }).then(res => res.ok ? res.json() : null),
        fetch(currentIncidentQueryUrl(box), { signal }).then(res => res.ok ? res.json() : null),
      ])
      if (signal.aborted) return
      source.setData({
        type: 'FeatureCollection',
        features: [
          ...historicFireFeatures(historic, year),
          ...currentPerimeterFeatures(current),
          ...currentIncidentFeatures(incidents),
        ],
      })
      return
    }
    if (layer.service?.dataset === 'snotel') {
      if (!snotelStationCache) {
        const res = await fetch(snotelStationsUrl(), { signal })
        if (!res.ok || signal.aborted) return
        snotelStationCache = parseSnotelStations(await res.json())
      }
      if (signal.aborted) return
      source.setData(snotelCollection(snotelInView(snotelStationCache, box)))
      return
    }
    if (layer.service?.dataset === 'drought') {
      if (!droughtCache) {
        const res = await fetch(DROUGHT_GEOJSON, { signal })
        if (!res.ok || signal.aborted) return
        droughtCache = droughtCollection(await res.json())
      }
      if (signal.aborted) return
      source.setData(droughtInView(droughtCache, box))
    }
  } catch {
    /* keep the last view */
  }
}

async function identifyFieldRaster(lng: number, lat: number): Promise<IdentifyHit | null> {
  const jobs: Array<Promise<IdentifyHit[]>> = []
  if (fieldLayerOn(RANGE_LAYER_ID)) {
    jobs.push(fetch(rangeIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseRangeIdentify).catch(() => []))
  }
  if (fieldLayerOn(MVUM_LAYER_ID)) {
    jobs.push(fetch(mvumIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseMvumIdentify).catch(() => []))
  }
  if (fieldLayerOn(BLM_ROUTES_LAYER_ID)) {
    jobs.push(fetch(blmIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseBlmIdentify).catch(() => []))
  }
  if (fieldLayerOn(WETLANDS_LAYER_ID)) {
    jobs.push(fetch(wetlandsIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseWetlandsIdentify).catch(() => []))
  }
  if (!jobs.length) return null
  const groups = await Promise.all(jobs)
  return groups.flat()[0] || null
}

async function fieldHitsAt(lng: number, lat: number): Promise<IdentifyHit[]> {
  const hits: IdentifyHit[] = []
  const jobs: Array<Promise<IdentifyHit[]>> = []
  if (fieldLayerOn(RANGE_LAYER_ID)) {
    jobs.push(fetch(rangeIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseRangeIdentify).catch(() => []))
  }
  if (fieldLayerOn(MVUM_LAYER_ID)) {
    jobs.push(fetch(mvumIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseMvumIdentify).catch(() => []))
  }
  if (fieldLayerOn(BLM_ROUTES_LAYER_ID)) {
    jobs.push(fetch(blmIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseBlmIdentify).catch(() => []))
  }
  if (fieldLayerOn(WETLANDS_LAYER_ID)) {
    jobs.push(fetch(wetlandsIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null).then(parseWetlandsIdentify).catch(() => []))
  }
  for (const group of await Promise.all(jobs)) hits.push(...group)
  return hits
}

function appendFieldDetails(host: HTMLElement, layerId: string, props: Record<string, unknown>, token: number) {
  appendRecordRows(host, fieldDetailRows(layerId, props))
  if (layerId !== SNOTEL_LAYER_ID) return
  const out = document.createElement('div')
  host.append(out)
  void loadSnotelReadout(out, String(props.stationTriplet || ''), token)
}

async function loadSnotelReadout(out: HTMLElement, triplet: string, token: number) {
  if (!triplet) {
    out.textContent = 'No station id on this SNOTEL site.'
    return
  }
  try {
    const end = new Date()
    const begin = new Date(end.getTime() - 7 * 86400000)
    const iso = (value: Date) => value.toISOString().slice(0, 10)
    const res = await fetch(snotelDataUrl(triplet, iso(begin), iso(end)), { signal: AbortSignal.timeout(10000) })
    if (token !== panelToken || !out.isConnected) return
    if (!res.ok) {
      out.textContent = 'The SNOTEL reading could not be loaded.'
      return
    }
    const readings = parseSnotelReadings(await res.json())
    out.replaceChildren()
    const latest = readings.at(-1)
    const summary = document.createElement('p')
    if (latest) {
      const swe = latest.snowWaterEq == null ? 'no snow-water reading' : `${latest.snowWaterEq} inches of snow water`
      const depth = latest.snowDepth == null ? 'no snow-depth reading' : `${latest.snowDepth} inches of snow`
      summary.textContent = `Latest on ${latest.date}: ${swe}, ${depth}.`
    } else {
      summary.textContent = 'No daily snow reading for this week.'
    }
    out.append(summary)
    if (readings.length) {
      const list = document.createElement('ul')
      for (const day of readings.slice(-5)) {
        const li = document.createElement('li')
        const swe = day.snowWaterEq == null ? '—' : `${day.snowWaterEq} in SWE`
        const depth = day.snowDepth == null ? '—' : `${day.snowDepth} in depth`
        li.textContent = `${day.date}: ${swe}, ${depth}`
        list.append(li)
      }
      out.append(list)
    }
  } catch {
    if (token !== panelToken || !out.isConnected) return
    out.textContent = 'The SNOTEL reading could not be loaded.'
  }
}

function setOfflineLayerNote(message: string | null) {
  const note = document.getElementById('offline-layer-note')
  if (!note) return
  note.hidden = !message
  note.textContent = message || ''
}

function syncOfflineBadge() {
  const badge = document.getElementById('offline-badge')
  const offline = isAppOffline()
  document.body.classList.toggle('is-offline', offline)
  if (badge) badge.hidden = !offline
  if (!offline) setOfflineLayerNote(null)
}

const weatherTimers = new Map<string, number>()
let weatherTicker = 0

/** Wind and alerts load only while their box is checked. Off means no request and an empty source. */
function scheduleWeatherLayer(layer: RegistryLayer, delay = WEATHER_DEBOUNCE_MS) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  if (!source) return
  window.clearTimeout(weatherTimers.get(layer.id))
  if (!fieldLayerOn(layer.id)) {
    weatherTimers.delete(layer.id)
    viewportAbort.get(layer.id)?.abort()
    viewportToken.set(layer.id, (viewportToken.get(layer.id) || 0) + 1)
    source.setData(emptyCollection())
    return
  }
  weatherTimers.set(layer.id, window.setTimeout(() => { void loadWeatherLayer(layer) }, delay))
}

function ensureWindImages() {
  if (!map) return
  for (const band of WIND_BANDS) {
    const name = windIconName(band.id)
    if (map.hasImage(name)) continue
    const image = windArrowImage(band.color)
    map.addImage(name, { width: image.width, height: image.height, data: image.data }, { pixelRatio: 1.4 })
  }
}

async function loadWeatherLayer(layer: RegistryLayer) {
  const source = map?.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
  const bounds = currentViewBounds()
  if (!source || !bounds || !map || !fieldLayerOn(layer.id) || isAppOffline()) return
  const zoom = map.getZoom()
  const box = { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north }
  const token = (viewportToken.get(layer.id) || 0) + 1
  viewportToken.set(layer.id, token)
  const live = () => viewportToken.get(layer.id) === token && fieldLayerOn(layer.id)
  try {
    if (layer.service?.dataset === 'nws-alerts') {
      if (!alertsInView(zoom)) {
        source.setData(emptyCollection())
        return
      }
      const signal = nextViewportSignal(layer.id, WEATHER_TIMEOUT_MS)
      const res = await fetch(alertQueryUrl(box, zoom), { signal })
      if (!res.ok || !live()) return
      const collection = alertCollection(await res.json())
      if (live()) source.setData(collection as unknown as GeoJSON.FeatureCollection)
      return
    }
    if (zoom < WIND_MIN_ZOOM) {
      source.setData(emptyCollection())
      return
    }
    const points = windGridPoints(box)
    const signal = nextViewportSignal(layer.id, WEATHER_TIMEOUT_MS)
    const res = await fetch(windQueryUrl(points), { signal })
    if (!res.ok || !live()) return
    const collection = windCollection(points, await res.json())
    if (!live()) return
    ensureWindImages()
    source.setData(collection as unknown as GeoJSON.FeatureCollection)
  } catch {
    /* keep the last view */
  }
}

/** Slider value for the radar as an opacity from 0 to 1. */
function radarPlaneOpacity(): number {
  const layer = registry.layers.find(item => item.id === RADAR_LAYER_ID)
  if (!layer) return 0.65
  return paintOpacity(styleOpacity(layer, RADAR_RASTER_LAYER_ID, 'raster-opacity'), overlayPercent(RADAR_LAYER_ID), defaultOpacityPercent(layer))
}

let radarPlane: RadarPlane3dLayer | null = null
let cloudsPlane: RadarPlane3dLayer | null = null

const GOES_PLANE_LAYER_ID = GOES_CLOUDS_LAYER_ID + '--plane3d'
const GOES_RASTER_LAYER_ID = GOES_CLOUDS_LAYER_ID + '--raster'
/** Pacific through CONUS, wider than the NEXRAD mosaic so West Coast clouds stay on the plane. */
const GOES_COVERAGE = { west: -155, south: 18, east: -60, north: 55 }

function cloudsPlaneOpacity(): number {
  const layer = registry.layers.find(item => item.id === GOES_CLOUDS_LAYER_ID)
  if (!layer) return GOES_OPACITY
  return paintOpacity(styleOpacity(layer, GOES_RASTER_LAYER_ID, 'raster-opacity'), overlayPercent(GOES_CLOUDS_LAYER_ID), defaultOpacityPercent(layer))
}

const radarBuffers = new RasterDoubleBuffer()
const cloudsBuffers = new RasterDoubleBuffer()
const radarSwap = new RadarSwapSession()
const cloudsSwap = new RadarSwapSession()
let radarPrefetchAbort: AbortController | null = null
let cloudsPrefetchAbort: AbortController | null = null
const weatherSourceWaitCancels = new Set<() => void>()
let radarShownFrame: RadarFrame | null = null

function weatherLayerRecord(layerId: string): RegistryLayer | undefined {
  return registry.layers.find(item => item.id === layerId)
}

function addWeatherBufferSlot(layer: RegistryLayer, slot: RasterSlot) {
  if (!map || slot === 'a') return
  const sourceId = rasterSlotSourceId(layer.id, slot)
  const paintId = rasterSlotLayerId(layer.id, slot)
  if (!map.getSource(sourceId)) {
    map.addSource(sourceId, {
      type: 'raster',
      tiles: [layer.service?.tiles || (layer.id === GOES_CLOUDS_LAYER_ID ? 'goes://{z}/{x}/{y}' : 'nexrad://{z}/{x}/{y}')],
      tileSize: 256,
      ...(layer.service?.maxzoom != null ? { maxzoom: layer.service.maxzoom } : {}),
    })
  }
  if (map.getLayer(paintId)) return
  paintOf.set(paintId, layer)
  const before = rasterSlotLayerId(layer.id, 'a')
  const spec = {
    id: paintId,
    type: 'raster' as const,
    source: sourceId,
    layout: { visibility: 'none' as const },
    paint: {
      'raster-opacity': 0,
      'raster-fade-duration': 0,
      'raster-opacity-transition': { duration: 0, delay: 0 },
    },
    ...(layer.service?.minzoom != null
      ? { minzoom: layer.service.minzoom }
      : layer.styles[0]?.minzoom != null ? { minzoom: layer.styles[0].minzoom } : {}),
  }
  if (map.getLayer(before)) map.addLayer(spec, before)
  else map.addLayer(spec)
}

function ensureWeatherDoubleBuffers() {
  if (!map) return
  for (const id of [RADAR_LAYER_ID, GOES_CLOUDS_LAYER_ID]) {
    const layer = weatherLayerRecord(id)
    if (!layer || !map.getSource(`src-${id}`)) continue
    addWeatherBufferSlot(layer, 'b')
  }
}

function applyWeatherSlotPaint(layerId: string, buffers: RasterDoubleBuffer, target: number, visible: boolean) {
  if (!map) return
  const opacities = rasterSlotOpacities(buffers.visible, visible ? target : 0)
  for (const slot of ['a', 'b'] as RasterSlot[]) {
    const paintId = rasterSlotLayerId(layerId, slot)
    if (!map.getLayer(paintId)) continue
    map.setLayoutProperty(paintId, 'visibility', visible ? 'visible' : 'none')
    map.setPaintProperty(paintId, 'raster-opacity', slot === 'a' ? opacities.a : opacities.b)
    map.setPaintProperty(paintId, 'raster-fade-duration', 0)
  }
}

function cancelWeatherSourceWaits() {
  for (const cancel of [...weatherSourceWaitCancels]) cancel()
  weatherSourceWaitCancels.clear()
}

function waitForRasterSource(sourceId: string, timeoutMs: number, isCancelled?: () => boolean): Promise<void> {
  if (!map) return Promise.resolve()
  const started = Date.now()
  return new Promise(resolve => {
    let sawReload = false
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      weatherSourceWaitCancels.delete(finish)
      map?.off('sourcedata', onData)
      window.clearTimeout(timer)
      resolve()
    }
    const onData = (event: { sourceId?: string; isSourceLoaded?: boolean; dataType?: string }) => {
      if (event.sourceId !== sourceId) return
      if (event.isSourceLoaded === false || map?.isSourceLoaded(sourceId) === false) sawReload = true
      if (sawReload && map?.isSourceLoaded(sourceId)) finish()
    }
    const timer = window.setTimeout(finish, timeoutMs)
    weatherSourceWaitCancels.add(finish)
    map.on('sourcedata', onData)
    const poll = () => {
      if (!map || finished) return
      if (isCancelled?.()) {
        finish()
        return
      }
      const loaded = map.isSourceLoaded(sourceId)
      if (!loaded) sawReload = true
      // Only treat the source as ready after setTiles has invalidated it, then finished.
      // Cached tiles can reload so quickly that the unloaded gap is a single frame.
      if (sawReload && loaded) {
        finish()
        return
      }
      if (Date.now() - started >= timeoutMs) {
        finish()
        return
      }
      window.setTimeout(poll, 16)
    }
    window.setTimeout(poll, 0)
  })
}

function tileUrlFor(template: string, z: number, x: number, y: number): string {
  return template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
}

function viewportWeatherTiles(maxZoom: number, coverage: { west: number; south: number; east: number; north: number }) {
  if (!map) return []
  const bounds = map.getBounds()
  const center = map.getCenter()
  return enumeratePlaneTiles(
    { west: bounds.getWest(), south: bounds.getSouth(), east: bounds.getEast(), north: bounds.getNorth() },
    map.getZoom(),
    center,
    64,
    coverage,
    maxZoom,
  )
}

function frameStamp(frame: RadarFrame | null): string | null {
  return frame && !frame.live && frame.id !== 'live' ? frame.id : null
}

function radarFrameKey(frame: RadarFrame | null): string {
  return frameCacheKey(frame?.id, !frame || !!frame.live, radarBucket())
}

function radarTilesFor(frame: RadarFrame | null): string {
  const stamp = frameStamp(frame)
  return radarTileUrl(stamp ? undefined : radarBucket(), stamp)
}

function goesTilesFor(frame: RadarFrame | null): string {
  const stamp = frameStamp(frame)
  return goesTileUrl(stamp ? undefined : radarBucket(), stamp)
}

async function loadWeatherSlot(
  layerId: string,
  slot: RasterSlot,
  tiles: string,
  timeoutMs: number,
  isCancelled?: () => boolean,
): Promise<void> {
  if (isCancelled?.()) return
  const source = map?.getSource(rasterSlotSourceId(layerId, slot)) as (maplibregl.RasterTileSource & { setTiles?: (tiles: string[]) => void }) | undefined
  source?.setTiles?.([tiles])
  await waitForRasterSource(rasterSlotSourceId(layerId, slot), timeoutMs, isCancelled)
}

async function showWeatherFrame(
  layerId: string,
  buffers: RasterDoubleBuffer,
  tiles: string,
  frameKey: string,
  opacity: number,
  plane: RadarPlane3dLayer | null,
  rasterMode: boolean,
  session: RadarSwapSession,
  token: number,
): Promise<void> {
  if (!map) return
  const stale = () => !session.isCurrent(token)
  if (stale()) return
  ensureWeatherDoubleBuffers()
  if (plane) {
    plane.setBucket(radarPlaneBucket())
    if (!rasterMode) {
      await plane.whenReady(RADAR_FRAME_READY_CEILING_MS, stale)
      if (stale()) return
      buffers.showOnVisible(frameKey)
      return
    }
  }
  if (!buffers.shown) {
    await loadWeatherSlot(layerId, buffers.visible, tiles, RADAR_FRAME_READY_CEILING_MS, stale)
    if (stale()) return
    buffers.showOnVisible(frameKey)
    applyWeatherSlotPaint(layerId, buffers, opacity, true)
    return
  }
  if (buffers.shown === frameKey) {
    applyWeatherSlotPaint(layerId, buffers, opacity, true)
    return
  }
  const hidden = buffers.hidden()
  if (!buffers.canSwapTo(frameKey)) {
    await loadWeatherSlot(layerId, hidden, tiles, RADAR_FRAME_READY_CEILING_MS, stale)
    if (stale()) return
    buffers.markHiddenReady(frameKey)
  }
  if (stale()) return
  buffers.swapTo(frameKey)
  applyWeatherSlotPaint(layerId, buffers, opacity, true)
}

async function prepareWeatherFrame(
  layerId: string,
  buffers: RasterDoubleBuffer,
  tiles: string,
  frameKey: string,
  session: RadarSwapSession,
  token: number,
): Promise<void> {
  if (!map || !buffers.shown || buffers.shown === frameKey || buffers.canSwapTo(frameKey)) return
  const stale = () => !session.isCurrent(token)
  await loadWeatherSlot(layerId, buffers.hidden(), tiles, RADAR_FRAME_READY_CEILING_MS, stale)
  if (stale()) return
  buffers.markHiddenReady(frameKey)
}

function prefetchWeatherTiles(
  kind: 'radar' | 'goes',
  frames: Array<RadarFrame | null>,
  signal: AbortSignal,
) {
  const maxZoom = kind === 'radar' ? RADAR_MAXZOOM : GOES_MAXZOOM
  const coverage = kind === 'radar' ? RADAR_COVERAGE : GOES_COVERAGE
  const tiles = viewportWeatherTiles(maxZoom, coverage)
  const loader = kind === 'radar' ? radarLoader() : goesLoader()
  const jobs: Array<() => Promise<unknown>> = []
  for (const frame of frames) {
    const template = kind === 'radar' ? radarTilesFor(frame) : goesTilesFor(frame)
    for (const tile of tiles) {
      jobs.push(() => loader.load(tileUrlFor(template, tile.z, tile.x, tile.y), signal))
    }
  }
  void runPrefetchPool(jobs, RADAR_PREFETCH_CONCURRENCY, signal)
}

function restoreWeatherPlanesToShown() {
  radarFrame = radarShownFrame
  const bucket = radarPlaneBucket()
  radarPlane?.setBucket(bucket)
  cloudsPlane?.setBucket(bucket)
}

function cancelRadarPlaybackWork() {
  radarSwap.cancel()
  cloudsSwap.cancel()
  cancelWeatherSourceWaits()
  radarPrefetchAbort?.abort()
  cloudsPrefetchAbort?.abort()
  radarPrefetchAbort = null
  cloudsPrefetchAbort = null
  radarBuffers.hiddenReady = null
  cloudsBuffers.hiddenReady = null
  restoreWeatherPlanesToShown()
}

async function showRadarPlaybackFrame(frame: RadarFrame | null): Promise<void> {
  radarFrame = frame
  if (!frame) {
    radarShownFrame = null
    radarBuffers.reset()
    cloudsBuffers.reset()
    return
  }
  const radarToken = radarSwap.begin()
  const cloudsToken = cloudsSwap.begin()
  const jobs: Promise<void>[] = []
  if (fieldLayerOn(RADAR_LAYER_ID)) {
    jobs.push(showWeatherFrame(
      RADAR_LAYER_ID,
      radarBuffers,
      radarTilesFor(frame),
      radarFrameKey(frame),
      radarPlaneOpacity(),
      radarPlane,
      radarPlaneMode(true, terrain3d.enabled) === 'raster',
      radarSwap,
      radarToken,
    ))
  }
  if (fieldLayerOn(GOES_CLOUDS_LAYER_ID)) {
    jobs.push(showWeatherFrame(
      GOES_CLOUDS_LAYER_ID,
      cloudsBuffers,
      goesTilesFor(frame),
      radarFrameKey(frame),
      cloudsPlaneOpacity(),
      cloudsPlane,
      radarPlaneMode(true, terrain3d.enabled) === 'raster',
      cloudsSwap,
      cloudsToken,
    ))
  }
  await Promise.all(jobs)
  if (!radarSwap.isCurrent(radarToken) || !cloudsSwap.isCurrent(cloudsToken)) return
  radarShownFrame = frame
}

async function prepareRadarPlaybackFrame(frame: RadarFrame | null): Promise<void> {
  if (!frame) return
  const radarToken = radarSwap.current
  const cloudsToken = cloudsSwap.current
  const jobs: Promise<void>[] = []
  if (fieldLayerOn(RADAR_LAYER_ID) && radarPlaneMode(true, terrain3d.enabled) === 'raster') {
    jobs.push(prepareWeatherFrame(RADAR_LAYER_ID, radarBuffers, radarTilesFor(frame), radarFrameKey(frame), radarSwap, radarToken))
  }
  if (fieldLayerOn(GOES_CLOUDS_LAYER_ID) && radarPlaneMode(true, terrain3d.enabled) === 'raster') {
    jobs.push(prepareWeatherFrame(GOES_CLOUDS_LAYER_ID, cloudsBuffers, goesTilesFor(frame), radarFrameKey(frame), cloudsSwap, cloudsToken))
  }
  await Promise.all(jobs)
}

function prefetchRadarPlaybackFrames(frames: Array<RadarFrame | null>) {
  radarPrefetchAbort?.abort()
  cloudsPrefetchAbort?.abort()
  radarPrefetchAbort = new AbortController()
  cloudsPrefetchAbort = new AbortController()
  if (fieldLayerOn(RADAR_LAYER_ID)) prefetchWeatherTiles('radar', frames, radarPrefetchAbort.signal)
  if (fieldLayerOn(GOES_CLOUDS_LAYER_ID)) prefetchWeatherTiles('goes', frames, cloudsPrefetchAbort.signal)
}

function syncCloudMode(cloudsOn: boolean = fieldLayerOn(GOES_CLOUDS_LAYER_ID)) {
  if (!map || !mapLive || !map.getLayer(GOES_RASTER_LAYER_ID)) return
  ensureWeatherDoubleBuffers()
  const mode = radarPlaneMode(cloudsOn, terrain3d.enabled)
  const visibility = mode === 'raster' ? 'visible' : 'none'
  applyWeatherSlotPaint(GOES_CLOUDS_LAYER_ID, cloudsBuffers, cloudsPlaneOpacity(), visibility === 'visible' && cloudsOn)
  if (mode === 'plane') {
    if (!map.getLayer(GOES_PLANE_LAYER_ID)) {
      cloudsPlane = new RadarPlane3dLayer({
        id: GOES_PLANE_LAYER_ID,
        bucket: radarPlaneBucket(),
        opacity: cloudsPlaneOpacity(),
        maxZoom: GOES_MAXZOOM,
        coverage: GOES_COVERAGE,
        altitudeM: 5600,
        tileUrl: goesPlaneTileUrl,
        deps: { loader: goesLoader() },
      })
      map.addLayer(cloudsPlane as unknown as maplibregl.CustomLayerInterface, GOES_RASTER_LAYER_ID)
    }
    return
  }
  if (map.getLayer(GOES_PLANE_LAYER_ID)) map.removeLayer(GOES_PLANE_LAYER_ID)
  cloudsPlane = null
  if (mode === 'off') abortGoesTiles()
}

function retileClouds(abort = true): Promise<void> {
  if (abort) abortGoesTiles()
  const frame = radarFrame
  cloudsPlane?.setBucket(radarPlaneBucket())
  if (!frame) {
    const source = map?.getSource(`src-${GOES_CLOUDS_LAYER_ID}`) as (maplibregl.RasterTileSource & { setTiles?: (tiles: string[]) => void }) | undefined
    source?.setTiles?.([goesTileUrl(radarBucket(), null)])
    return Promise.resolve()
  }
  return showRadarPlaybackFrame(frame)
}

/**
 * Radar draws one of two ways. Flat map: the ordinary draped raster layer. 3D terrain: that layer is hidden and
 * the cloud plane draws instead, so radar never double-renders and never folds over the mountains. With radar off
 * both are gone and the plane's textures and fetches are released. Safe to call repeatedly.
 */
function syncRadarMode(radarOn: boolean = fieldLayerOn(RADAR_LAYER_ID)) {
  if (!map || !mapLive || !map.getLayer(RADAR_RASTER_LAYER_ID)) return
  ensureWeatherDoubleBuffers()
  const mode = radarPlaneMode(radarOn, terrain3d.enabled)
  const visibility = mode === 'raster' ? 'visible' : 'none'
  applyWeatherSlotPaint(RADAR_LAYER_ID, radarBuffers, radarPlaneOpacity(), visibility === 'visible' && radarOn)
  if (mode === 'plane') {
    if (!map.getLayer(RADAR_PLANE_LAYER_ID)) {
      radarPlane = new RadarPlane3dLayer({ bucket: radarPlaneBucket(), opacity: radarPlaneOpacity() })
      map.addLayer(radarPlane as unknown as maplibregl.CustomLayerInterface, RADAR_RASTER_LAYER_ID)
    }
    return
  }
  if (map.getLayer(RADAR_PLANE_LAYER_ID)) map.removeLayer(RADAR_PLANE_LAYER_ID)
  radarPlane = null
  if (mode === 'off') abortRadarTiles()
}

let radarFrame: RadarFrame | null = null

function radarPlaneBucket(): number | string {
  if (radarFrame && !radarFrame.live && radarFrame.id && radarFrame.id !== 'live') return `frame:${radarFrame.id}`
  return radarBucket()
}

function retileRadar(abort = true): Promise<void> {
  if (abort) abortRadarTiles()
  const frame = radarFrame
  radarPlane?.setBucket(radarPlaneBucket())
  if (!frame) {
    const source = map?.getSource(`src-${RADAR_LAYER_ID}`) as (maplibregl.RasterTileSource & { setTiles?: (tiles: string[]) => void }) | undefined
    source?.setTiles?.([radarTileUrl(radarBucket(), null)])
    return Promise.resolve()
  }
  return showRadarPlaybackFrame(frame)
}

function retileSnow() {
  const bucket = radarBucket()
  const depth = map?.getSource(`src-${SNOW_DEPTH_LAYER_ID}`) as (maplibregl.RasterTileSource & { setTiles?: (tiles: string[]) => void }) | undefined
  const swe = map?.getSource(`src-${SNOW_SWE_LAYER_ID}`) as (maplibregl.RasterTileSource & { setTiles?: (tiles: string[]) => void }) | undefined
  if (fieldLayerOn(SNOW_DEPTH_LAYER_ID)) depth?.setTiles?.([snowDepthTiles(bucket)])
  if (fieldLayerOn(SNOW_SWE_LAYER_ID)) swe?.setTiles?.([snowSweTiles(bucket)])
}

/** One timer for the three weather layers. It does nothing while they are off. */
function startWeatherRefresh() {
  if (weatherTicker) return
  for (const id of [ALERTS_LAYER_ID, WIND_LAYER_ID]) {
    const layer = registry.layers.find(item => item.id === id)
    if (layer && fieldLayerOn(id)) scheduleWeatherLayer(layer, 0)
  }
  weatherTicker = window.setInterval(() => {
    if (document.hidden || isAppOffline() || !map) return
    if (fieldLayerOn(RADAR_LAYER_ID)) {
      radarPlayback?.refreshLive()
      if (!radarFrame || radarFrame.live) retileRadar()
    }
    if (fieldLayerOn(GOES_CLOUDS_LAYER_ID) && (!radarFrame || radarFrame.live)) retileClouds()
    if (fieldLayerOn(SNOW_DEPTH_LAYER_ID) || fieldLayerOn(SNOW_SWE_LAYER_ID)) retileSnow()
    for (const id of [ALERTS_LAYER_ID, WIND_LAYER_ID]) {
      const layer = registry.layers.find(item => item.id === id)
      if (layer && fieldLayerOn(id)) scheduleWeatherLayer(layer, 0)
    }
  }, WEATHER_REFRESH_MS)
}

/** NWS alert polygons under a screen point. Empty unless the alerts layer is on. */
function alertsAtPoint(point: { x: number; y: number }): Array<Partial<AlertProps>> {
  const paintId = `${ALERTS_LAYER_ID}--0`
  if (!map || !fieldLayerOn(ALERTS_LAYER_ID) || !map.getLayer(paintId)) return []
  const hits = map.queryRenderedFeatures([point.x, point.y], { layers: [paintId] })
  return uniqueAlerts(hits.map(hit => hit.properties as Partial<AlertProps>))
}

function openWeatherAlerts(alerts: Array<Partial<AlertProps>>, at: { lat: number; lng: number }) {
  const detailToken = ++panelToken
  etToken += 1
  elevationToken += 1
  resetLidarSession()
  landPopup?.remove()
  zonePopupZone = null
  openSpot = null
  clearTempClickPinMarker()
  selection = null
  $('details-heading').textContent = alerts.length === 1 ? alertTitle(alerts[0]) : `${alerts.length} weather alerts here`
  const host = $('details-content')
  host.replaceChildren()
  for (const alert of alerts) {
    const card = document.createElement('section')
    card.dataset.field = 'weather-alert'
    const paint = (detail: Awaited<ReturnType<typeof fetchAlertDetail>>) => {
      card.replaceChildren()
      if (alerts.length > 1) {
        const title = document.createElement('h3')
        title.textContent = alertTitle(alert)
        card.append(title)
      }
      appendRecordRows(card, alertRows(alert, detail))
      const href = alertDetailUrl(alert)
      if (href) {
        const link = document.createElement('a')
        link.href = href
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = 'NWS alert details'
        card.append(link)
      }
    }
    paint(null)
    host.append(card)
    void fetchAlertDetail(alert).then(detail => {
      if (!detail || detailToken !== panelToken || !card.isConnected) return
      paint(detail)
    })
  }
  const cite = document.createElement('p')
  cite.className = 'fine'
  cite.textContent = 'NOAA National Weather Service. Check weather.gov for the official text.'
  host.append(cite)
  appendInspectorActions(host, { spot: { lat: at.lat, lon: at.lng }, star: null })
  $('details').classList.add('open')
  writeHash()
}

async function refreshViewportLayers() {
  if (stage2Fixture() || !map) return
  if (isAppOffline()) {
    setOfflineLayerNote(OFFLINE_LAYER_NOTE)
    return
  }
  setOfflineLayerNote(null)
  schedulePersistedWater()
  const bounds = cameraQueryBounds()
  for (const layer of registry.layers) {
    if (layer.kind !== 'service' || layer.service?.mode !== 'viewport') continue
    if (isPersistedWaterLayer(layer.id)) continue
    const source = map.getSource(`src-${layer.id}`) as maplibregl.GeoJSONSource | undefined
    if (!source) continue
    if (isWeatherViewportDataset(layer.service.dataset)) {
      scheduleWeatherLayer(layer)
      continue
    }
    if (isClimateViewportDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const input = document.querySelector<HTMLInputElement>(`input[data-layer="${layer.id}"]`)
      const minzoom = layer.service.minzoom ?? 0
      if (!input?.checked || map.getZoom() < minzoom) {
        source.setData(emptyCollection())
        continue
      }
      try {
        const collection = await fetchSnowfallView({
          west: bounds.west,
          south: bounds.south,
          east: bounds.east,
          north: bounds.north,
        })
        if (viewportToken.get(layer.id) !== token) continue
        source.setData(collection as unknown as GeoJSON.FeatureCollection)
      } catch {
        /* keep the last view */
      }
      continue
    }
    if (isFieldViewportDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, layer.service.dataset === 'drought' ? 30000 : 12000)
      await refreshFieldViewport(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (isInfraViewportDataset(layer.service.dataset) || layer.service.dataset === 'zoning') {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, 12000)
      await refreshInfraOrZoning(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (isNationalOverlayDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, 15000)
      await refreshNationalOverlay(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (isEpaOverlayDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, 15000)
      await refreshEpaOverlay(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (isNaturalResourceViewportDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, 15000)
      await refreshNaturalResources(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (isProMapViewportDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, 15000)
      await refreshProMapLayers(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (isWave2ViewportDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, 15000)
      await refreshWave2Layers(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (isNortheastViewportDataset(layer.service.dataset)) {
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      const signal = nextViewportSignal(layer.id, 20000)
      await refreshNortheast(layer, signal)
      if (viewportToken.get(layer.id) !== token) continue
      continue
    }
    if (layer.service.dataset === 'plss') {
      const west = bounds.west
      const south = bounds.south
      const east = bounds.east
      const north = bounds.north
      const span = Math.max(Math.abs(east - west), Math.abs(north - south))
      const zoom = map.getZoom()
      syncPlssHints(document, zoom, span)
      const toggles = readPlssToggles(document)
      const levels = toggles.parent ? plssLevelsToLoad(zoom, span, toggles) : []
      if (!levels.length) {
        source.setData(emptyCollection())
        continue
      }
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      try {
        const parts = await Promise.all(levels.map(async level => {
          const res = await fetch(plssQueryUrl(level, west, south, east, north), { signal: AbortSignal.timeout(12000) })
          if (!res.ok) return null
          return plssToGeoJSON(await res.json(), level)
        }))
        if (viewportToken.get(layer.id) !== token) continue
        if (parts.every(part => part == null)) continue
        const features = parts.flatMap(part => part?.features ?? [])
        source.setData({ type: 'FeatureCollection', features } as unknown as GeoJSON.FeatureCollection)
      } catch {
        /* keep the last view */
      }
      continue
    }
    if (isWildlifeAccessDataset(layer.service.dataset)) {
      const input = document.querySelector<HTMLInputElement>(`input[data-layer="${layer.id}"]`)
      const west = bounds.west
      const south = bounds.south
      const east = bounds.east
      const north = bounds.north
      const span = Math.max(Math.abs(east - west), Math.abs(north - south))
      const kind = layer.service.dataset === 'habitat' ? 'habitat' : 'migration'
      const enabled = !!input?.checked && wildlifeAccessInView(kind, map.getZoom(), span)
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      viewportAbort.get(layer.id)?.abort()
      if (!enabled) {
        source.setData(emptyCollection())
        continue
      }
      const urls = wildlifeViewQueryUrls(layer.id, west, south, east, north, wildlifeOffsetDegrees(map.getZoom()))
      if (!urls.length) {
        source.setData(emptyCollection())
        continue
      }
      const signal = nextViewportSignal(layer.id, 12000)
      try {
        const pages = await Promise.all(urls.map(async url => {
          const res = await fetch(url, { signal })
          if (!res.ok) return [] as GeoJSON.Feature[]
          const serviceId = serviceIdForQueryUrl(url)
          if (!serviceId) return [] as GeoJSON.Feature[]
          return featuresFromWildlifePayload(serviceId, await res.json())
        }))
        if (viewportToken.get(layer.id) !== token) continue
        source.setData({ type: 'FeatureCollection', features: pages.flat() })
      } catch {
        /* keep the last view */
      }
      continue
    }
    if (layer.service.dataset === 'hunt' || layer.service.dataset === 'access') {
      const input = document.querySelector<HTMLInputElement>(`input[data-layer="${layer.id}"]`)
      const west = bounds.west
      const south = bounds.south
      const east = bounds.east
      const north = bounds.north
      const span = Math.max(Math.abs(east - west), Math.abs(north - south))
      const kind = layer.service.dataset === 'access' ? 'access' : 'hunt'
      const enabled = !!input?.checked && polygonsInView(kind, map.getZoom(), span)
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      viewportAbort.get(layer.id)?.abort()
      if (!enabled) {
        clearAccessFeatureState(layer.id)
        source.setData(emptyCollection())
        continue
      }
      const url = viewQueryUrl(layer.id, west, south, east, north, outlineOffsetDegrees(map.getZoom()))
      if (!url) {
        clearAccessFeatureState(layer.id)
        source.setData(emptyCollection())
        continue
      }
      const signal = nextViewportSignal(layer.id, 12000)
      try {
        const res = await fetch(url, { signal })
        if (!res.ok || viewportToken.get(layer.id) !== token) continue
        const collection = featuresFromEsri(layer.id, await res.json())
        if (viewportToken.get(layer.id) !== token) continue
        clearAccessFeatureState(layer.id)
        source.setData(collection)
      } catch {
        /* keep the last view */
      }
      continue
    }
    if (layer.service.dataset === 'taxlots') {
      const input = document.querySelector<HTMLInputElement>(`input[data-layer="${layer.id}"]`)
      const west = bounds.west
      const south = bounds.south
      const east = bounds.east
      const north = bounds.north
      const enabled = !!input?.checked && map.getZoom() >= TAX_LOTS_MIN_ZOOM
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      if (!enabled) {
        source.setData(emptyCollection())
        continue
      }
      const states = currentViewportStates()
      const urls = states
        .map(state => ({ state, url: taxLotViewUrl(state, west, south, east, north) }))
        .filter((row): row is { state: string; url: string } => Boolean(row.url))
      if (!urls.length) {
        source.setData(emptyCollection())
        continue
      }
      try {
        const pages = await Promise.all(urls.map(async row => {
          const res = await fetch(row.url, { signal: AbortSignal.timeout(12000) })
          if (!res.ok) return [] as Array<Record<string, unknown>>
          return taxLotsToGeoJSON(row.state, await res.json()).features
        }))
        if (viewportToken.get(layer.id) !== token) continue
        source.setData({ type: 'FeatureCollection', features: pages.flat() } as unknown as GeoJSON.FeatureCollection)
      } catch {
        /* keep the last view */
      }
      continue
    }
    if (isLiveViewportDataset(layer.service.dataset)) {
      const input = document.querySelector<HTMLInputElement>(`input[data-layer="${layer.id}"]`)
      const west = bounds.west
      const south = bounds.south
      const east = bounds.east
      const north = bounds.north
      const minzoom = layer.service.minzoom ?? 0
      const enabled = !!input?.checked && map.getZoom() >= minzoom && layerInViewport(layer.state)
      const token = (viewportToken.get(layer.id) || 0) + 1
      viewportToken.set(layer.id, token)
      if (!enabled) {
        source.setData(emptyCollection())
        continue
      }
      const sourceDef = liveSourceById(layer.id)
      const timeout = sourceDef?.timeoutMs || 12000
      try {
        if (layer.service.dataset === 'padus') {
          const states = padusLiveStates(currentViewportStates())
          const url = padusViewUrl(west, south, east, north, states)
          if (!url) {
            source.setData(emptyCollection())
            continue
          }
          const res = await fetch(url, { signal: AbortSignal.timeout(timeout) })
          if (!res.ok || viewportToken.get(layer.id) !== token) continue
          source.setData(padusToGeoJSON(await res.json()) as unknown as GeoJSON.FeatureCollection)
          continue
        }
        if (!sourceDef) {
          source.setData(emptyCollection())
          continue
        }
        const payload = await loadLiveJson(liveViewUrl(sourceDef, west, south, east, north), timeout, Boolean(sourceDef.jsonp))
        if (viewportToken.get(layer.id) !== token) continue
        const collection = sourceDef.kind === 'parcels'
          ? liveParcelsToGeoJSON(sourceDef.state, payload)
          : livePointsToGeoJSON(sourceDef, payload)
        if (viewportToken.get(layer.id) !== token) continue
        source.setData(collection as unknown as GeoJSON.FeatureCollection)
      } catch {
        /* keep the last view */
      }
    }
  }
  raiseSmartFeedLayers()
}

function paintKind(paintId: string, layerId: string, sourceLayer?: string | null): 'point' | 'line' | 'area' {
  if (isPointLayer(layerId)) return 'point'
  const type = map?.getLayer(paintId)?.type
  if (type === 'circle' || type === 'symbol') return 'point'
  if (type === 'line' || isCanalLayer(layerId, sourceLayer)) return 'line'
  return 'area'
}

function visibleClickPaintIds(): { points: string[]; lines: string[]; areas: string[] } {
  const points: string[] = []
  const lines: string[] = []
  const areas: string[] = []
  if (!map) return { points, lines, areas }
  for (const [paintId, layer] of paintOf) {
    if (!map.getLayer(paintId)) continue
    if (map.getLayoutProperty(paintId, 'visibility') === 'none') continue
    if (paintId.endsWith('--raster')) continue
    const kind = paintKind(paintId, layer.id, layer.sourceLayer)
    if (kind === 'point') points.push(paintId)
    else if (kind === 'line') lines.push(paintId)
    else areas.push(paintId)
  }
  for (const extra of ['link-points', 'events-points', 'canal-names']) {
    if (map.getLayer(extra) && map.getLayoutProperty(extra, 'visibility') !== 'none') {
      if (extra === 'canal-names') lines.push(extra)
      else points.push(extra)
    }
  }
  return { points, lines, areas }
}

function queryClickedPaint(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature[] {
  if (!map) return []
  const { points, lines, areas } = visibleClickPaintIds()
  return [
    ...(points.length ? map.queryRenderedFeatures(pointHitBox(point.x, point.y), { layers: points }) : []),
    ...(lines.length ? map.queryRenderedFeatures(pointHitBox(point.x, point.y, LINE_HIT_PX), { layers: lines }) : []),
    ...(areas.length ? map.queryRenderedFeatures(spotHitBox(point.x, point.y, false), { layers: areas }) : []),
  ]
}

function featureFromHit(hit: maplibregl.MapGeoJSONFeature): SpotFeature | null {
  const layer = paintOf.get(hit.layer.id)
  if (layer) {
    return {
      layerId: layer.id,
      title: layer.title,
      sourceLayer: layer.sourceLayer,
      properties: { ...(hit.properties || {}) } as Record<string, unknown>,
    }
  }
  if (hit.layer.id === 'link-points') {
    return {
      layerId: 'link-points',
      title: 'Water right',
      sourceLayer: 'pods',
      properties: { ...(hit.properties || {}) } as Record<string, unknown>,
    }
  }
  if (hit.layer.id === 'events-points') {
    return {
      layerId: 'events-points',
      title: 'Activity notice',
      properties: { ...(hit.properties || {}) } as Record<string, unknown>,
    }
  }
  if (hit.layer.id === 'canal-names') {
    return {
      layerId: 'nhd-canals',
      title: 'Canals and ditches',
      sourceLayer: 'canals',
      properties: { ...(hit.properties || {}) } as Record<string, unknown>,
    }
  }
  return null
}

function clickedSpotFeatures(point: { x: number; y: number }): SpotFeature[] {
  const out: SpotFeature[] = []
  // Regional outlines (basins, hunt units, habitat, aquifers) are broad background:
  // list them after every real feature so a Place of Use, Parcel, or Public Land leads.
  const regional: SpotFeature[] = []
  for (const hit of queryClickedPaint(point)) {
    const feature = featureFromHit(hit)
    if (!feature) continue
    const expanded = expandMiningClaimSpotFeatures(feature)
    if (
      isRegionalBoundaryLayer(feature.layerId)
      || isRegionalBoundaryLayer(hit.layer.id)
      || isAdministrativeBasinLayer(feature.layerId)
      || isAdministrativeBasinLayer(hit.layer.id)
    ) regional.push(...expanded)
    else out.push(...expanded)
  }
  out.push(...regional)
  for (const hit of countyCoverageHits(point)) {
    out.push({
      layerId: 'county-coverage',
      title: 'County coverage',
      properties: { ...(hit.properties || {}) } as Record<string, unknown>,
    })
  }
  return out
}

function visiblePolygonHits(point: { x: number; y: number }): StackHit[] {
  if (!map) return []
  const order = map.getLayersOrder()
  const hits: StackHit[] = []
  for (const hit of queryClickedPaint(point)) {
    const feature = featureFromHit(hit)
    if (!feature) continue
    for (const expanded of expandMiningClaimSpotFeatures(feature)) {
      hits.push({
        ...expanded,
        paintId: hit.layer.id,
        geometryType: hit.geometry?.type || null,
        paintIndex: order.indexOf(hit.layer.id),
      })
    }
  }
  return visiblePolygonStack(hits)
}

function clickPointForDetails(
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null; id?: unknown },
): { x: number; y: number; lng: number; lat: number } | null {
  if (!map) return null
  if (lastPouPickPoint) {
    const lngLat = map.unproject([lastPouPickPoint.x, lastPouPickPoint.y])
    return { x: lastPouPickPoint.x, y: lastPouPickPoint.y, lng: lngLat.lng, lat: lngLat.lat }
  }
  if (lastMapPoint) {
    const projected = map.project([lastMapPoint.lng, lastMapPoint.lat])
    return { x: projected.x, y: projected.y, lng: lastMapPoint.lng, lat: lastMapPoint.lat }
  }
  const anchor = focusAnchor(props, focus)
  if (!anchor) return null
  const projected = map.project([anchor.lon, anchor.lat])
  return { x: projected.x, y: projected.y, lng: anchor.lon, lat: anchor.lat }
}

function layerIsOn(layerId: string): boolean {
  if (layerId === MANAGER_LAYER_ID) return managersShown()
  return fieldLayerOn(layerId)
}

function showLayerFromPanel(layerId: string) {
  if (layerIsVisible(layerCatalog, layerId) || (layerId === MANAGER_LAYER_ID && managersShown())) return
  addCatalogLayer(layerId)
  afterCatalogChange(layerId)
}

function visibleLayerIds(): Set<string> {
  return new Set(currentlyOnLayers())
}

async function fetchJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

async function lookupHiddenAt(lng: number, lat: number): Promise<SpotFeature[]> {
  if (isAppOffline()) return []
  const state = stateIdAt(lng, lat)
  const prefix = state.toLowerCase()
  const jobs: Array<Promise<SpotFeature[]>> = []
  const parcelId = registry.layers.some(item => item.id === `${prefix}-parcels`) ? `${prefix}-parcels` : TAX_LOTS_LAYER_ID
  if (!layerIsOn(parcelId) && !layerIsOn(TAX_LOTS_LAYER_ID)) {
    const url = parcelPointUrl(state, lng, lat)
    if (url) {
      jobs.push(fetchJson(url).then(payload => {
        const feature = parcelFeatureAt(state, payload)
        if (!feature) return []
        return [{ ...feature, layerId: parcelId }]
      }))
    }
  }
  const publicId = `${prefix}-public-land`
  if (registry.layers.some(item => item.id === publicId) && !layerIsOn(publicId)) {
    jobs.push(fetchJson(padusPointUrl(lng, lat)).then(payload => padusFeaturesAt(state, payload)))
  }
  if (registry.layers.some(item => item.id === `${prefix}-grazing`) && !layerIsOn(`${prefix}-grazing`)) {
    jobs.push(fetchJson(grazingPointUrl(lng, lat)).then(payload => grazingFeaturesAt(state, payload)))
  }
  if (registry.layers.some(item => item.id === `${prefix}-easements`) && !layerIsOn(`${prefix}-easements`)) {
    jobs.push(fetchJson(easementPointUrl(lng, lat)).then(payload => easementFeaturesAt(state, payload)))
  }
  if (!layerIsOn('nifc-fires')) {
    jobs.push(fetchJson(firePointUrl(lng, lat)).then(payload => fireFeaturesAt(payload)))
  }
  if (!layerIsOn('nfhl-flood')) {
    jobs.push(fetchJson(femaIdentifyUrl(lng, lat)).then(payload => {
      if (!payload) return []
      return parseFloodZones(payload).map(zone => ({
        layerId: 'nfhl-flood',
        title: 'Flood zones',
        sourceLayer: 'flood',
        properties: { zone: zone.zone, subtype: zone.subtype, id: zone.id },
      }))
    }))
  }
  if (!layerIsOn('usfws-critical-habitat')) {
    jobs.push((async () => {
      const urls = wildlifePointQueryUrls('usfws-critical-habitat', lng, lat)
      const pages = await Promise.all(urls.map(url => fetchJson(url)))
      return pages.flatMap((payload, index) => {
        const serviceId = serviceIdForQueryUrl(urls[index])
        if (!payload || !serviceId) return []
        return recordsFromWildlifePayload(serviceId, payload).map(record => ({
          layerId: 'usfws-critical-habitat',
          title: 'Critical habitat',
          sourceLayer: 'habitat',
          properties: { ...record },
        }))
      })
    })())
  }
  const pouLayer = registry.layers.find(item => item.id === `${prefix}-pou`)
  if (pouLayer && !layerIsOn(pouLayer.id) && pouLayer.sourceUrl) {
    const url = pouPointUrl(pouLayer.sourceUrl, lng, lat)
    if (url) jobs.push(fetchJson(url).then(payload => pouFeaturesAt(pouLayer.id, payload)))
  }
  const groups = await Promise.all(jobs)
  return groups.flat()
}

async function appendAlsoAtSpot(host: HTMLElement, lng: number, lat: number, token: number, seed: SpotFeature[] = []) {
  const collected = [...seed]
  const hidden = await lookupHiddenAt(lng, lat)
  if (token !== panelToken || !host.isConnected) return
  collected.push(...hidden)
  const hits = hiddenAlsoHits(collected, visibleLayerIds())
  fillAlsoAtSpot(host, hits, { isOn: layerIsOn, show: showLayerFromPanel })
}

function appendClickInspection(
  host: HTMLElement,
  layer: RegistryLayer,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null; id?: unknown },
  token: number,
) {
  fillFeatureKey(host, layer, props)
  const at = clickPointForDetails(props, focus)
  const stack = at ? visiblePolygonHits({ x: at.x, y: at.y }) : []
  if (!stack.some(item => item.layerId === layer.id)) {
    stack.unshift({
      layerId: layer.id,
      title: layer.title,
      sourceLayer: layer.sourceLayer,
      properties: props,
      geometryType: 'Polygon',
    })
  }
  fillLayersAtSpot(host, stack, registry.layers)
  if (!at) return
  fillOverlapStack(host, stack, registry.layers, { collapsible: true })
  void appendAlsoAtSpot(host, at.lng, at.lat, token, stack)
}

function renderedSpotFeatures(lng: number, lat: number): SpotFeature[] {
  if (!map) return []
  return clickedSpotFeatures(map.project([lng, lat])).filter(feature => feature.layerId !== 'county-coverage')
}

function mapHasClickableFeature(point: { x: number; y: number }): boolean {
  return queryClickedPaint(point).length > 0 || countyCoverageHits(point).length > 0
}

let stage2Cache: { features?: Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }> } | null = null
let etToken = 0

function placeEtId(layerId: string, props: Record<string, unknown>, featureId: unknown): string | null {
  const id = pouId(props) || (featureId != null && featureId !== '' ? String(featureId) : '')
  return id ? `${layerId}:${id}` : null
}

function appendWaterUse(host: HTMLElement, token: number, input: {
  lng: number
  lat: number
  ring?: number[][] | null
  acres?: number | null
  placeId?: string | null
}) {
  const button = createWaterUseButton(() => { void showEvapotranspiration(host, button, token, input) })
  host.append(button)
}

async function showEvapotranspiration(
  host: HTMLElement,
  button: HTMLButtonElement,
  token: number,
  input: { lng: number; lat: number; ring?: number[][] | null; acres?: number | null; placeId?: string | null },
) {
  const restore = () => {
    button.disabled = false
    button.textContent = OPENET_BUTTON
  }
  try {
    if (isAppOffline()) {
      button.remove()
      const paragraph = document.createElement('p')
      paragraph.dataset.field = 'et-offline'
      paragraph.className = 'fine'
      paragraph.textContent = OFFLINE_OPENET_NOTE
      host.append(paragraph)
      return
    }
    const res = await fetch('/api/openet', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        lng: input.lng,
        lat: input.lat,
        ...(input.ring && input.ring.length ? { ring: input.ring } : {}),
        ...(input.acres != null ? { acres: input.acres } : {}),
        ...(input.placeId ? { placeId: input.placeId } : {}),
      }),
      signal: AbortSignal.timeout(20000),
    })
    if (token !== etToken || !host.isConnected) return
    if (res.status === 404) {
      restore()
      return
    }
    const data = await res.json() as OpenEtResult
    const line = openEtMessage(data)
    if (!line) {
      restore()
      return
    }
    button.remove()
    const paragraph = document.createElement('p')
    paragraph.dataset.field = data.reason === 'busy' ? 'et-busy' : 'et'
    paragraph.textContent = line
    host.append(paragraph)
  } catch {
    if (button.isConnected) restore()
  }
}

async function loadStage2File() {
  if (stage2Cache) return stage2Cache
  const res = await fetch('/data/fixtures/stage2.geojson')
  stage2Cache = res.ok ? await res.json() : { features: [] }
  return stage2Cache
}

function ensureTransferHighlightLayer() {
  if (map.getSource('transfer-highlight')) return
  map.addSource('transfer-highlight', { type: 'geojson', data: emptyCollection() })
  map.addLayer({
    id: 'transfer-highlight-pod',
    type: 'circle',
    source: 'transfer-highlight',
    filter: ['==', ['get', 'kind'], 'pod'],
    paint: {
      'circle-radius': 5,
      'circle-color': '#0f766e',
      'circle-opacity': 0.85,
      'circle-stroke-width': 2,
      'circle-stroke-color': '#ffffff',
    },
  })
  raisePointLayers()
}

function showTransferHighlight(item: NearbyTransfer) {
  clearLinks()
  selectedTransferId = item.id
  ensureTransferHighlightLayer()
  const source = map.getSource('transfer-highlight') as maplibregl.GeoJSONSource | undefined
  source?.setData({
    type: 'FeatureCollection',
    features: item.places.filter(place => place.kind === 'pod').map(place => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [place.lon, place.lat] as [number, number] },
      properties: { kind: 'pod' },
    })),
  })
  if (item.current.length) setPouLinkFilter(pouMatchFilter(item.current) as FilterSpecification)
  const bounds = boundsOf(item.places)
  if (!bounds) return
  const narrow = window.matchMedia('(max-width: 768px)').matches
  const sheetOpen = document.body.classList.contains('sheet-expanded')
  const bottom = narrow ? (sheetOpen ? Math.round(Math.min(window.innerHeight * 0.72, 560)) : 96) : 48
  map.fitBounds(bounds, {
    padding: { top: narrow ? 24 : 48, bottom, left: narrow ? 16 : 48, right: narrow ? 16 : 48 },
    maxZoom: 13,
  })
}

function markTransferSelection(id: string) {
  const section = document.getElementById('transfers-nearby')
  if (!section) return
  for (const button of section.querySelectorAll<HTMLButtonElement>('button[data-transfer]')) {
    button.setAttribute('aria-pressed', button.dataset.transfer === id ? 'true' : 'false')
  }
}

function transferLine(text: string, className: string): HTMLSpanElement {
  const line = document.createElement('span')
  line.className = className
  line.textContent = text
  return line
}

async function appendTransfersNearby(host: HTMLElement, lat: number, lng: number) {
  if (!changesCatalog) await loadChanges()
  if (!host.isConnected || !openSpot || openSpot.lat !== lat || openSpot.lng !== lng) return
  if (stateIdAt(lng, lat) !== 'ID') {
    const note = document.createElement('p')
    note.className = 'fine'
    note.textContent = TRANSFER_UNAVAILABLE
    host.append(note)
    return
  }
  const section = document.createElement('section')
  section.id = 'transfers-nearby'
  section.className = 'transfer-nearby'
  const title = document.createElement('h3')
  title.textContent = 'Transfers nearby'
  section.append(title)
  const nearby = transfersNear(collectTransfers(changesCatalog, activityEvents), lat, lng)
  if (!nearby.length) {
    const empty = document.createElement('p')
    empty.textContent = TRANSFER_EMPTY
    section.append(empty)
    host.append(section)
    return
  }
  const today = localToday()
  const list = document.createElement('ul')
  for (const item of nearby) {
    const row = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.transfer = item.id
    button.setAttribute('aria-pressed', 'false')
    const statusText = item.protest && item.status === `Protest deadline ${item.protest}` ? '' : item.status
    const label = [
      formatCalendarDate(item.date),
      item.applicant,
      amountLine(item),
      statusText,
      item.protest ? `Protest window ${formatCalendarDate(item.protest)}` : '',
    ].filter(Boolean).join(', ')
    button.setAttribute('aria-label', label)
    button.append(transferLine(formatCalendarDate(item.date), 'transfer-date'))
    if (item.applicant) button.append(transferLine(item.applicant, 'transfer-applicant'))
    const amounts = amountLine(item)
    if (amounts) button.append(transferLine(amounts, 'transfer-amount'))
    if (statusText) button.append(transferLine(statusText, 'transfer-status'))
    button.addEventListener('click', () => {
      if (selectedTransferId === item.id) {
        clearLinks()
        markTransferSelection('')
        return
      }
      showTransferHighlight(item)
      markTransferSelection(item.id)
    })
    row.append(button)
    if (item.protest) {
      const deadline = document.createElement('p')
      const open = protestOpen(item.protest, today)
      deadline.className = open ? 'protest-open' : 'fine'
      const lead = document.createElement(open ? 'strong' : 'span')
      lead.textContent = 'Protest window '
      deadline.append(lead, document.createTextNode(formatCalendarDate(item.protest)))
      row.append(deadline)
    }
    if (/^https?:\/\//.test(item.docs)) {
      const link = document.createElement('a')
      link.href = item.docs
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = 'Documents'
      row.append(link)
    }
    list.append(row)
  }
  section.append(list)
  host.append(section)
}

async function openSpotReport(lat: number, lng: number, clicked: SpotFeature[] = []) {
  const detailToken = ++panelToken
  etToken += 1
  resetLidarSession()
  openSpot = { lat, lng }
  dropTempClickPin(lat, lng)
  selection = null
  clearLinks()
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  if (selectedLand) setLandFlag(selectedLand, 'selected', false)
  selectedLand = null
  const heading = $('details-heading')
  heading.textContent = "What's here"
  const host = $('details-content')
  host.replaceChildren()
  fillClickedFeatureCards(host, clicked)
  fillClickedCardsWithKeys(host, clicked, registry.layers)
  const stackedSpotClaims = clicked.flatMap(feature => (
    feature.layerId.split('--')[0] === MINING_CLAIMS_LAYER_ID ? miningClaimsFromProperties(feature.properties) : []
  ))
  if (stackedSpotClaims.length > 1) fillMiningClaimPicker(host, stackedSpotClaims)
  const spotPoint = map ? map.project([lng, lat]) : null
  fillLayersAtSpot(host, spotPoint ? visiblePolygonHits(spotPoint) : clicked, registry.layers)
  const where = document.createElement('p')
  where.textContent = formatSpot(lat, lng)
  host.append(where)
  const elevationGen = ++elevationToken
  void fetchElevationFeet(lng, lat).then(feet => {
    if (feet == null || elevationGen !== elevationToken || !where.isConnected) return
    if (!openSpot || openSpot.lat !== lat || openSpot.lng !== lng) return
    const line = document.createElement('p')
    line.dataset.field = 'elevation'
    line.setAttribute('role', 'status')
    line.textContent = elevationLine(feet)
    const aspect = host.querySelector('[data-field="aspect"]')
    if (aspect) aspect.before(line)
    else where.after(line)
    if (lastDossier) lastDossier.elevation = elevationLine(feet)
  })
  void fetchAspectDegrees(lng, lat).then(degrees => {
    if (degrees == null || elevationGen !== elevationToken || !where.isConnected) return
    if (!openSpot || openSpot.lat !== lat || openSpot.lng !== lng) return
    const line = document.createElement('p')
    line.dataset.field = 'aspect'
    line.setAttribute('role', 'status')
    line.textContent = aspectLine(degrees)
    const elevation = host.querySelector('[data-field="elevation"]')
    ;(elevation || where).after(line)
  })
  if (!isAppOffline()) {
    void fetchCurrentWeather(lat, lng).then(weather => {
      const text = weatherLine(weather)
      if (!text || elevationGen !== elevationToken || !where.isConnected) return
      if (!openSpot || openSpot.lat !== lat || openSpot.lng !== lng) return
      const line = document.createElement('p')
      line.dataset.field = 'weather'
      line.setAttribute('role', 'status')
      line.textContent = text
      const anchor = host.querySelector('[data-field="aspect"]') || host.querySelector('[data-field="elevation"]') || where
      anchor.after(line)
    })
    if (fieldLayerOn(SNOW_DEPTH_LAYER_ID) || fieldLayerOn(SNOW_SWE_LAYER_ID)) {
      void fetchSnowSample(lat, lng).then(sample => {
        if (!sample || elevationGen !== elevationToken || !where.isConnected) return
        if (!openSpot || openSpot.lat !== lat || openSpot.lng !== lng) return
        const weather = host.querySelector('[data-field="weather"]')
        const anchor = weather || host.querySelector('[data-field="aspect"]') || host.querySelector('[data-field="elevation"]') || where
        if (fieldLayerOn(SNOW_DEPTH_LAYER_ID)) {
          const text = snowDepthLine(sample)
          if (text) {
            const line = document.createElement('p')
            line.dataset.field = 'snow-depth'
            line.setAttribute('role', 'status')
            line.textContent = text
            anchor.after(line)
          }
        }
        if (fieldLayerOn(SNOW_SWE_LAYER_ID)) {
          const text = snowSweLine(sample)
          if (text) {
            const line = document.createElement('p')
            line.dataset.field = 'snow-swe'
            line.setAttribute('role', 'status')
            line.textContent = text
            const depth = host.querySelector('[data-field="snow-depth"]')
            ;(depth || anchor).after(line)
          }
        }
      })
    }
    if (fieldLayerOn(PRECIP_LAYER_ID)) {
      void fetchPrecipNormal(lat, lng).then(inches => {
        const text = precipLine(inches)
        if (!text || elevationGen !== elevationToken || !where.isConnected) return
        if (!openSpot || openSpot.lat !== lat || openSpot.lng !== lng) return
        const line = document.createElement('p')
        line.dataset.field = 'precip-normal'
        line.setAttribute('role', 'status')
        line.textContent = text
        const anchor = host.querySelector('[data-field="snow-swe"]') || host.querySelector('[data-field="snow-depth"]') || host.querySelector('[data-field="weather"]') || host.querySelector('[data-field="aspect"]') || host.querySelector('[data-field="elevation"]') || where
        anchor.after(line)
      })
    }
    if (fieldLayerOn(SNOWFALL_LAYER_ID)) {
      void fetchSnowfallAt(lat, lng).then(text => {
        if (!text || elevationGen !== elevationToken || !where.isConnected) return
        if (!openSpot || openSpot.lat !== lat || openSpot.lng !== lng) return
        const line = document.createElement('p')
        line.dataset.field = 'snowfall-normal'
        line.setAttribute('role', 'status')
        line.textContent = text
        const anchor = host.querySelector('[data-field="precip-normal"]') || host.querySelector('[data-field="snow-swe"]') || host.querySelector('[data-field="snow-depth"]') || host.querySelector('[data-field="weather"]') || host.querySelector('[data-field="aspect"]') || host.querySelector('[data-field="elevation"]') || where
        anchor.after(line)
      })
    }
  }
  appendLidarLookup(host, lat, lng)
  if (map && fieldLayerOn(ALERTS_LAYER_ID)) {
    const here = alertsAtPoint(map.project([lng, lat]))
    if (here.length) {
      const line = document.createElement('p')
      line.dataset.field = 'weather-alerts'
      const label = document.createElement('strong')
      label.textContent = 'NWS alerts here: '
      line.append(label, document.createTextNode(here.map(item => alertSummaryLine(item)).join('; ')))
      host.append(line)
    }
  }
  const status = document.createElement('p')
  status.className = 'fine'
  status.setAttribute('role', 'status')
  status.textContent = SPOT_LOOKUP_STATUS
  host.append(status)
  $('details').classList.add('open')
  const collected: SpotFeature[] = []
  const stale = () => detailToken !== panelToken || !host.isConnected || !openSpot || openSpot.lat !== lat || openSpot.lng !== lng
  try {
  if (stage2Fixture()) {
    const file = await loadStage2File()
    if (stale()) return
    for (const feature of featuresAt(file?.features || [], lng, lat)) {
      const props = feature.properties || {}
      if (props.layer === 'huc') continue
      collected.push({
        layerId: String(props.layer || ''),
        title: String(props.title || props.layer || ''),
        sourceLayer: props.sourceLayer == null ? null : String(props.sourceLayer),
        properties: props,
      })
    }
  } else {
    collected.push(...(clicked.length ? clicked : renderedSpotFeatures(lng, lat)))
    if (clicked.length) collected.push(...renderedSpotFeatures(lng, lat))
    if (isAppOffline()) {
      status.textContent = OFFLINE_SPOT_NOTE
    } else {
    const pad = 0.02
    const canalPad = 0.01
    const [flood, soil, stream, survey, canal] = await Promise.allSettled([
      fetch(femaIdentifyUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null),
      fetchSoilUnit(lng, lat),
      fetch(hydroQueryUrl(3, lng - pad, lat - pad, lng + pad, lat + pad), { signal: AbortSignal.timeout(10000) }).then(res => res.ok ? res.json() : null),
      fetch(plssPointUrl(lng, lat), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null),
      fetch(canalQueryUrl(lng - canalPad, lat - canalPad, lng + canalPad, lat + canalPad, 0.0002), { signal: AbortSignal.timeout(8000) }).then(res => res.ok ? res.json() : null),
    ])
    if (stale()) return
    if (flood.status === 'fulfilled' && flood.value) {
      for (const zone of parseFloodZones(flood.value)) {
        collected.push({
          layerId: 'nfhl-flood',
          title: 'Flood zones',
          sourceLayer: 'flood',
          properties: { zone: zone.zone, subtype: zone.subtype, id: zone.id },
        })
      }
    }
    if (soil.status === 'fulfilled' && soil.value) {
      const unit = soil.value
      collected.push({
        layerId: 'ssurgo-soils',
        title: 'Soils',
        sourceLayer: 'soils',
        properties: soilFeatureProperties(unit),
      })
    }
    if (stream.status === 'fulfilled' && stream.value) {
      const nearest = nearestHydro(stream.value, lng, lat, 'stream')
      if (nearest) {
        collected.push({
          layerId: 'nhd-streams',
          title: 'Streams',
          sourceLayer: 'streams',
          properties: { gnis_name: nearest.name, kind: 'stream' },
        })
      }
    }
    if (canal.status === 'fulfilled' && canal.value) {
      const nearest = nearestCanal(canal.value, lng, lat)
      if (nearest) {
        collected.push({
          layerId: 'nhd-canals',
          title: 'Canals and ditches',
          sourceLayer: 'canals',
          properties: { ...nearest },
        })
      }
    }
    if (!collected.some(feature => feature.sourceLayer === 'canals' || feature.layerId === 'nhd-canals')) {
      const painted = renderedCanalAt(lng, lat)
      if (painted) collected.push(painted)
    }
    if (survey.status === 'fulfilled' && survey.value) {
      const label = plssPointLabel(survey.value)
      if (label) {
        collected.push({
          layerId: 'plss-grid',
          title: 'Township and section',
          sourceLayer: 'plss',
          properties: { plss: label },
        })
      }
    }
    const placeLayers = registry.layers.filter(item =>
      item.ready !== false
      && (item.service?.dataset === 'hunt' || item.service?.dataset === 'access' || item.id === 'blm-sma')
      && layerMatchesState(item.state, stateIdAt(lng, lat)))
    const places = await Promise.allSettled(placeLayers.map(async item => {
      const url = pointQueryUrl(item.id, lng, lat)
      if (!url) return null
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
      if (!res.ok) return null
      const record = recordFromPayload(item.id, await res.json())
      if (!record) return null
      return {
        layerId: item.id,
        title: item.title,
        sourceLayer: item.sourceLayer,
        properties: { ...record },
      }
    }))
    if (stale()) return
    for (const place of places) {
      if (place.status === 'fulfilled' && place.value) collected.push(place.value)
    }
    const pointState = stateIdAt(lng, lat)
    collected.push(...await wildlifeAtPoint(pointState, lng, lat))
    if (stale()) return
    const wildlifeLayers = registry.layers.filter(item =>
      item.ready !== false
      && isWildlifeAccessLayer(item.id)
      && layerMatchesState(item.state, pointState)
      && fieldLayerOn(item.id))
    const wildlifeHits = await Promise.allSettled(wildlifeLayers.map(async item => {
      const urls = wildlifePointQueryUrls(item.id, lng, lat)
      const pages = await Promise.all(urls.map(async url => {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
        if (!res.ok) return []
        const serviceId = serviceIdForQueryUrl(url)
        if (!serviceId) return []
        return recordsFromWildlifePayload(serviceId, await res.json())
      }))
      return pages.flat().map(record => ({
        layerId: item.id,
        title: item.title,
        sourceLayer: item.sourceLayer,
        properties: { ...record },
      }))
    }))
    if (stale()) return
    for (const hit of wildlifeHits) {
      if (hit.status === 'fulfilled') collected.push(...hit.value)
    }
    if (!collected.some(feature => feature.layerId === TAX_LOTS_LAYER_ID || feature.sourceLayer === 'taxlots')) {
      const taxUrl = taxLotPointUrl(pointState, lng, lat)
      if (taxUrl) {
        try {
          const res = await fetch(taxUrl, { signal: AbortSignal.timeout(8000) })
          if (res.ok) {
            const record = taxLotFromPayload(pointState, await res.json())
            if (record) {
              collected.push({
                layerId: TAX_LOTS_LAYER_ID,
                title: 'Tax Lots / Assessor',
                sourceLayer: 'taxlots',
                properties: {
                  pid: record.pid,
                  o: record.owner,
                  ac: record.acres,
                  assessed: record.assessedValue,
                  taxClass: record.taxClass,
                  cty: record.county,
                  situs: record.situs,
                },
              })
            }
          }
        } catch {
          /* coverage note stays on the tax-lot layer */
        }
      }
    }
    collected.push(...await fieldHitsAt(lng, lat))
    if (stale()) return
    const zoningFeed = feedAtPoint(lng, lat)
    if (zoningFeed) {
      try {
        const res = await fetch(zoningPointUrl(zoningFeed, lng, lat), { signal: AbortSignal.timeout(8000) })
        if (res.ok) {
          const hit = parseZoningHit(zoningFeed, await res.json())
          collected.push({
            layerId: ZONING_LAYER_ID,
            title: 'Zoning',
            sourceLayer: 'zoning',
            properties: hit
              ? {
                  code: hit.code,
                  description: hit.description,
                  jurisdiction: hit.jurisdiction,
                  href: hit.href,
                  name: hit.code || hit.description,
                }
              : {
                  code: '',
                  description: ZONING_NO_DISTRICT,
                  jurisdiction: zoningFeed.title,
                  href: zoningFeed.official,
                  name: ZONING_NO_DISTRICT,
                },
          })
        }
      } catch {
        /* fallback stays on a later click if the feed is silent */
      }
    } else if (!collected.some(feature => feature.layerId === ZONING_LAYER_ID || feature.sourceLayer === 'zoning')) {
      const fallback = zoningFallback(lng, lat, pointState)
      collected.push({
        layerId: ZONING_LAYER_ID,
        title: 'Zoning',
        sourceLayer: 'zoning',
        properties: {
          unpublished: true,
          name: fallback.message,
          portalLabel: fallback.portalLabel,
          href: fallback.href,
        },
      })
    }
    if (stale()) return
    }
  }
    if (stale()) return
    const rows = spotRows(collected)
    fillSpotReport(host, status, rows)
    void appendAlsoAtSpot(host, lng, lat, detailToken, collected)
    const feedNote = stateFeedNote(stateIdAt(lng, lat), registry.layers)
    if (feedNote) {
      const note = document.createElement('p')
      note.className = 'fine'
      note.dataset.field = 'state-feed'
      note.textContent = feedNote
      host.append(note)
    }
    host.classList.add('dossier-card')
    lastDossier = dossierFromSpotRows(formatSpot(lat, lng).replace(',', ', '), rows)
    void enrichSpotDossier(lat, lng, collected)
  } catch {
    if (!stale() && status.isConnected && status.textContent === SPOT_LOOKUP_STATUS) {
      status.textContent = ''
      status.hidden = true
    }
  }
  if (stale()) return
  await appendTransfersNearby(host, lat, lng)
  if (stale()) return
  appendInspectorActions(host, {
    star: {
      kind: 'spot',
      id: formatSpot(lat, lng),
      label: `Spot ${formatSpot(lat, lng)}`,
      added: new Date().toISOString().slice(0, 10),
      lat,
      lng,
    },
  })
  appendStateAgencyCite(host, stateIdAt(lng, lat))
  void appendPublishedAccounting(host, detailToken, { lon: lng, lat }, {})
  writeHash()
}

function renderDiversionRows(
  list: HTMLElement,
  status: HTMLElement,
  pods: PodLink[],
  anchors: LngLat[],
  empty: string,
  note: HTMLElement | null,
  mode: 'right' | 'wdid',
) {
  list.replaceChildren()
  if (!pods.length) {
    status.hidden = false
    status.textContent = empty
    writeLinkNote(note, 'place', mode, EMPTY_LINKS)
    return
  }
  const origin = anchors[0] || null
  const capped = omitDiversionLines(pods.length)
  let showLines = !capped
  let showAllRows = false
  let selected: PodLink | null = null

  const paintMap = () => {
    const data = linkCollection(pods, anchors, { lines: showLines })
    setLinkData(selected ? markDiversion(data, selected) : data)
  }

  const draw = () => {
    list.replaceChildren()
    writeLinkNote(note, 'place', mode, linkCollection(pods, anchors, { lines: showLines }), capped && !showLines)
    if (capped) {
      const note = document.createElement('p')
      note.className = 'fine'
      note.textContent = `${pods.length.toLocaleString('en-US')} diversions — too many to draw lines`
      const toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'text-link'
      toggle.textContent = showLines ? 'Hide lines' : 'Show all lines'
      toggle.setAttribute('aria-pressed', showLines ? 'true' : 'false')
      toggle.addEventListener('click', () => {
        showLines = !showLines
        paintMap()
        draw()
      })
      list.append(note, toggle)
    }
    if (selected) {
      status.hidden = false
      status.textContent = diversionStatus(selected.wr)
      const back = document.createElement('button')
      back.type = 'button'
      back.className = 'text-link'
      back.textContent = 'Show all diversions'
      back.addEventListener('click', () => {
        selected = null
        paintMap()
        draw()
      })
      list.append(back)
    } else if (!capped) {
      status.hidden = true
    } else {
      status.hidden = true
    }
    const { nearest, rest } = nearestDiversions(pods, origin)
    const ordered = showAllRows ? [...nearest, ...rest] : nearest
    const rows = selected
      ? pods.filter(pod => pod.wr === selected!.wr && pod.lon === selected!.lon && pod.lat === selected!.lat)
      : ordered
    for (const pod of rows) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'search-hit'
      const index = pods.indexOf(pod)
      button.textContent = diversionRowLabel(pod, index + 1, pods.length)
      if (selected) button.setAttribute('aria-current', 'true')
      button.addEventListener('click', () => {
        selected = pod
        paintMap()
        if (!map.getBounds().contains([pod.lon, pod.lat])) map.panTo([pod.lon, pod.lat])
        draw()
      })
      list.append(button)
    }
    if (!selected && rest.length && !showAllRows) {
      const more = document.createElement('button')
      more.type = 'button'
      more.className = 'text-link'
      more.textContent = `Show all ${pods.length.toLocaleString('en-US')}`
      more.addEventListener('click', () => {
        showAllRows = true
        draw()
      })
      list.append(more)
    }
  }
  paintMap()
  draw()
}

const FIXTURE_HUC: HucRecord = {
  code: '170501140403',
  name: 'Crane Creek-Boise River',
  downstream: '170501140404',
}

async function focusLinkedRight(wr: string) {
  openSpot = null
  clearTempClickPinMarker()
  selection = null
  $('details-heading').textContent = `Water right ${wr}`
  resetLidarSession()
  const host = $('details-content')
  host.replaceChildren()
  const lead = document.createElement('p')
  const strong = document.createElement('strong')
  strong.textContent = `Water right ${wr}`
  lead.append(strong)
  host.append(lead)
  const rights = [wr]
  const pods = podsForRights(rights, await indexesFor(rights, 'p'))
  const places = placesForRights(rights, await indexesFor(rights, 'u'))
  setLinkData(linkCollection(pods, places))
  setPouLinkFilter(pouMatchFilter(rights) as FilterSpecification)
  const points = [...pods, ...places]
  const bounds = boundsOf(points)
  if (bounds) map.fitBounds(bounds, { padding: 48, maxZoom: 13 })
  let record: HucRecord | null = null
  let relation: ReturnType<typeof relateWatershed> = 'unknown'
  if (stage2Fixture()) {
    record = FIXTURE_HUC
    const here = referencePin()
    const pinCode = here ? FIXTURE_HUC.code : null
    relation = relateWatershed(pinCode, record.code, [], [])
    const file = await loadStage2File()
    const huc = (file?.features || []).find(feature => feature.properties?.layer === 'huc')
    const geometry = huc?.geometry
    drawHuc(geometry && geometry.type === 'Polygon' ? geometry as { type: 'Polygon'; coordinates: number[][][] } : null)
  } else if (points[0]) {
    const hit = await fetchHucAt(points[0].lon, points[0].lat)
    record = hit?.record || null
    drawHuc(hit?.polygon || null)
    const here = referencePin()
    if (here && record) {
      const pinHit = await fetchHucAt(here.lng, here.lat)
      const downPin = pinHit ? await chainFrom(pinHit.record) : []
      const downRight = await chainFrom(record)
      relation = relateWatershed(pinHit?.record.code || null, record.code, downPin, downRight)
    }
  }
  const section = document.createElement('section')
  section.id = 'watershed'
  const title = document.createElement('h3')
  title.textContent = hucTitle(record)
  const sentence = document.createElement('p')
  sentence.textContent = relationSentence(relation, record?.name || '')
  section.append(title, sentence)
  const note = affectNote(relation)
  if (note) {
    const affect = document.createElement('p')
    affect.className = 'may-affect'
    affect.textContent = note
    section.append(affect)
  }
  host.append(section)
  appendStar(host, {
    kind: 'right',
    id: wr,
    label: wr,
    added: new Date().toISOString().slice(0, 10),
  })
  $('details').classList.add('open')
  writeHash()
}

function openStarred() {
  openSpot = null
  clearTempClickPinMarker()
  selection = null
  $('details-heading').textContent = 'Starred'
  resetLidarSession()
  const host = $('details-content')
  host.replaceChildren()
  const intro = document.createElement('p')
  intro.className = 'fine'
  intro.textContent = 'Saved in this browser only. Starring does not send alerts. To follow new filings, watch an area.'
  host.append(intro)
  if (!starStore.items.length) {
    const empty = document.createElement('p')
    empty.textContent = 'Use Star on a right or a place. Open jumps back to it. Unstar removes it.'
    host.append(empty)
  }
  for (const item of starStore.items) {
    const block = document.createElement('section')
    block.className = 'spot-group'
    const title = document.createElement('h3')
    title.textContent = item.kind === 'right' ? `Water right ${item.label}` : item.label
    block.append(title)
    const row = document.createElement('p')
    const open = document.createElement('button')
    open.type = 'button'
    open.className = 'header-btn'
    open.textContent = 'Open'
    open.setAttribute('aria-label', `Open ${item.label}`)
    open.addEventListener('click', () => { void openStarredItem(item) })
    const remove = document.createElement('button')
    remove.type = 'button'
    remove.className = 'header-btn'
    remove.textContent = 'Unstar'
    remove.setAttribute('aria-label', `Unstar ${item.label}`)
    remove.addEventListener('click', () => {
      starStore = toggleStar(starStore, item)
      persistStars()
      openStarred()
    })
    row.append(open, document.createTextNode(' '), remove)
    block.append(row)
    host.append(block)
  }
  $('details').classList.add('open')
  writeHash()
}

async function openStarredItem(item: WatchItem) {
  if (item.kind === 'spot' && item.lat != null && item.lng != null) {
    map.flyTo({ center: [item.lng, item.lat], zoom: Math.max(map.getZoom(), 12) })
    await openSpotReport(item.lat, item.lng)
    return
  }
  await focusLinkedRight(item.id)
}

async function openStage2() {
  if (!stage2Fixture()) return
  const events = await fetch('/data/fixtures/stage2-events.jsonl')
  if (events.ok) {
    activityEvents = parseEventLog(await events.text())
    activityNotices = mergeWaterNotices(activityEvents)
    activityExample = true
    $('activity-example').hidden = false
    renderActivity()
  }
  map.jumpTo({ center: [-116.202, 43.615], zoom: 13 })
  const panel = new URLSearchParams(location.search).get('panel')
  if (panel === 'watch' || panel === 'starred') {
    starStore = {
      items: [
        { kind: 'right', id: '34-600', label: '34-600', added: '2026-11-01' },
        { kind: 'spot', id: '43.61500,-116.20200', label: 'Spot 43.61500,-116.20200', added: '2026-11-01', lat: 43.615, lng: -116.202 },
      ],
      seenAt: '',
    }
    openStarred()
    return
  }
  if (panel === 'right') {
    const created = createWaypoint({
      lat: 43.615,
      lng: -116.202,
      title: 'Pinned place',
      category: 'custom',
      color: '#b45309',
    })
    if (created) {
      waypointState = insertWaypoint(waypointState, created)
      selectedWaypointId = created.id
      syncWaypointUi()
    }
    await focusLinkedRight('34-600')
    return
  }
  if (panel === 'diversion') {
    const layer = registry.layers.find(item => item.id === 'id-pou')
    if (!layer) return
    const file = await loadStage2File()
    const feature = (file?.features || []).find(item => item.properties?.layer === 'id-pou')
    openDetails(layer, feature?.properties || { wr: '34-600', wrs: '34-600', gid: 'pou-1' }, {
      geometry: (feature?.geometry || null) as maplibregl.GeoJSONFeature['geometry'] | null,
    })
    return
  }
  await openSpotReport(43.615, -116.202)
}

function addLinkLayers() {
  if (map.getSource('links')) return
  map.addSource('links', { type: 'geojson', data: EMPTY_LINKS })
  map.addLayer({
    id: 'link-casing',
    type: 'line',
    source: 'links',
    filter: ['==', ['get', 'kind'], 'line'],
    paint: {
      'line-color': '#083344',
      'line-width': 3.5,
      'line-opacity': 0.8,
    },
  })
  map.addLayer({
    id: 'link-lines',
    type: 'line',
    source: 'links',
    filter: ['==', ['get', 'kind'], 'line'],
    paint: {
      'line-color': '#22d3ee',
      'line-width': 1.75,
      'line-dasharray': [2, 2],
      'line-opacity': 1,
    },
  })
  map.addLayer({
    id: 'link-points',
    type: 'circle',
    source: 'links',
    filter: ['==', ['get', 'kind'], 'pod'],
    paint: {
      'circle-radius': 8,
      'circle-color': '#22d3ee',
      'circle-opacity': 0.35,
      'circle-stroke-width': 2,
      'circle-stroke-color': '#ecfeff',
    },
  })
  map.addLayer({
    id: 'link-focus',
    type: 'circle',
    source: 'links',
    filter: ['all', ['==', ['get', 'kind'], 'pod'], ['==', ['get', 'on'], '1']],
    paint: {
      'circle-radius': 14,
      'circle-color': '#f59e0b',
      'circle-opacity': 0.5,
      'circle-stroke-width': 3,
      'circle-stroke-color': '#fffbeb',
    },
  })
  const hidden = noHitFilter()
  const highlight = (sourceId: string, fillId: string, lineId: string) => {
    const source = map.getSource(sourceId)
    if (!source || map.getLayer(lineId)) return
    const vector = source.type === 'vector' ? { 'source-layer': 'pou' as const } : {}
    map.addLayer({
      id: fillId,
      type: 'fill',
      source: sourceId,
      ...vector,
      filter: hidden,
      paint: { 'fill-color': '#0891b2', 'fill-opacity': 0.18 },
    })
    map.addLayer({
      id: lineId,
      type: 'line',
      source: sourceId,
      ...vector,
      filter: hidden,
      minzoom: 5,
      paint: { 'line-color': '#0891b2', 'line-width': 2.25, 'line-opacity': 1 },
    })
  }
  for (const layer of registry.layers) {
    if (!isPouLayer(layer.id)) continue
    if (layer.id === 'id-pou') highlight('src-id-pou', 'pou-linked-fill', 'pou-linked')
    else highlight(`src-${layer.id}`, `${layer.id}-linked-fill`, `${layer.id}-linked`)
  }
  addWaterTraceLayers()
  raisePointLayers()
}

async function loadBasinLinks(prefix: 'p' | 'u', basin: string): Promise<LinkRows> {
  const cache = prefix === 'p' ? podLinkCache : pouLinkCache
  const cacheKey = `${statePrefix()}:${prefix}${basin}`
  let pending = cache.get(cacheKey)
  if (!pending) {
    pending = (async () => {
      const res = await fetch(dataFile('links', prefix, basin))
      if (res.ok) return parseLinkIndex(await res.json())
      if (prefix === 'p') {
        const rows = await loadIndex('p', basin)
        const index: LinkRows = {}
        for (const [key, pods] of Object.entries(podIndexFromSearch(rows))) {
          index[key] = pods.map(pod => pod.o ? { lon: pod.lon, lat: pod.lat, o: pod.o } : { lon: pod.lon, lat: pod.lat })
        }
        return index
      }
      return {}
    })()
    cache.set(cacheKey, pending)
  }
  return pending
}

async function indexesFor(rights: string[], prefix: 'p' | 'u', areas?: string[]): Promise<Map<string, LinkRows>> {
  if (stage2Fixture()) {
    const pods: LinkRows = { '34-600': [{ lon: -116.201, lat: 43.612, src: 'Alder Creek' }] }
    const places: LinkRows = { '34-600': [{ lon: -116.205, lat: 43.608 }] }
    return new Map([['34', prefix === 'p' ? pods : places]])
  }
  const basins = areas?.length
    ? [...new Set(areas)]
    : [...new Set(rights.map(areaKeyOfRight).filter((basin): basin is string => !!basin))]
  const pairs = await Promise.all(basins.map(async basin => [basin, await loadBasinLinks(prefix, basin)] as const))
  return new Map(pairs)
}

function screenOf(feature: maplibregl.MapGeoJSONFeature): { x: number; y: number } | null {
  const anchor = geometryAnchor(feature.geometry)
  if (!anchor) return null
  const projected = map.project([anchor.lon, anchor.lat])
  return { x: projected.x, y: projected.y }
}

function activePointLayerIds(): string[] {
  // Every published point layer in view is queried, including viewport services
  // such as EPA ECHO and infrastructure pins. Otherwise a county, parcel, or claim
  // polygon under the dot wins the click.
  return collectActivePointLayerIds({
    layers: registry.layers,
    alwaysIds: [waterLayer('pods')?.id, waterLayer('wells')?.id, GAUGE_LAYER_ID, SNOTEL_LAYER_ID, FIRE_LAYER_ID],
    viewportSpecialIds: [DISPUTE_LAYER_ID, CURTAILMENT_LAYER_ID, ...INFRA_POINT_LAYER_IDS],
    inViewport: layerInViewport,
    published: layerPublished,
  })
}

function topPoint(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature | null {
  const layers = visiblePaintIds(activePointLayerIds())
  if (map.getLayer('link-points')) layers.push('link-points')
  if (!layers.length) return null
  const hits = map.queryRenderedFeatures(pointHitBox(point.x, point.y), { layers })
  const located = []
  for (const feature of hits) {
    const owner = feature.layer.id === 'link-points' ? '' : paintOf.get(feature.layer.id)?.id
    if ((owner === CURTAILMENT_LAYER_ID || owner === FIRE_LAYER_ID) && feature.geometry?.type !== 'Point') continue
    const at = screenOf(feature)
    if (!at) continue
    const layerId = owner
    located.push({ item: feature, x: at.x, y: at.y, rank: isPointLayer(layerId) || owner === CURTAILMENT_LAYER_ID ? 2 : 0 })
  }
  return closestLocated(point.x, point.y, located)
}

function countyHatchImage(): ImageData | null {
  const size = 12
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.clearRect(0, 0, size, size)
  ctx.fillStyle = 'rgba(107, 114, 128, 0.28)'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = 'rgba(55, 65, 81, 0.75)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, size)
  ctx.lineTo(size, 0)
  ctx.moveTo(-size / 2, size / 2)
  ctx.lineTo(size / 2, -size / 2)
  ctx.moveTo(size / 2, size + size / 2)
  ctx.lineTo(size + size / 2, size / 2)
  ctx.stroke()
  return ctx.getImageData(0, 0, size, size)
}

function parcelsLayerOn(): boolean {
  return currentViewportStates().some(state => {
    const id = `${state.toLowerCase()}-parcels`
    const layer = registry.layers.find(item => item.id === id)
    if (!layer || !layerPublished(layer)) return false
    const input = document.querySelector<HTMLInputElement>(`input[data-layer="${id}"]`)
    return input ? input.checked : layer.defaultOn
  })
}

function syncCountyCoverage() {
  if (!map?.getLayer(COVERAGE_HATCH_ID)) return
  const states = currentViewportStates()
  const visibility = coverageVisibleForStates(states, parcelsLayerOn()) ? 'visible' : 'none'
  for (const id of [COVERAGE_HATCH_ID, COVERAGE_TINT_ID, COVERAGE_LINE_ID]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility)
  }
  const filters = coverageFiltersForStates(states)
  map.setFilter(COVERAGE_HATCH_ID, filters.hatch as FilterSpecification)
  map.setFilter(COVERAGE_LINE_ID, filters.hatch as FilterSpecification)
  map.setFilter(COVERAGE_TINT_ID, filters.tint as FilterSpecification)
}

function addCountyCoverageLayers() {
  if (!map || map.getSource(COVERAGE_SOURCE_ID)) return
  let pattern = false
  try {
    const image = countyHatchImage()
    if (image && !map.hasImage(COVERAGE_HATCH_IMAGE)) {
      map.addImage(COVERAGE_HATCH_IMAGE, image)
      pattern = true
    }
  } catch {
    pattern = false
  }
  map.addSource(COVERAGE_SOURCE_ID, {
    type: 'geojson',
    data: '/data/county-coverage.geojson',
  })
  const states = currentViewportStates()
  const filters = coverageFiltersForStates(states)
  const visibility = coverageVisibleForStates(states, parcelsLayerOn()) ? 'visible' : 'none'
  map.addLayer({
    id: COVERAGE_HATCH_ID,
    type: 'fill',
    source: COVERAGE_SOURCE_ID,
    filter: filters.hatch as FilterSpecification,
    layout: { visibility },
    paint: pattern
      ? { 'fill-pattern': COVERAGE_HATCH_IMAGE, 'fill-opacity': 0.8 }
      : { 'fill-color': '#6b7280', 'fill-opacity': 0.35 },
  })
  map.addLayer({
    id: COVERAGE_TINT_ID,
    type: 'fill',
    source: COVERAGE_SOURCE_ID,
    filter: filters.tint as FilterSpecification,
    layout: { visibility },
    paint: { 'fill-color': '#d6c49a', 'fill-opacity': 0.16 },
  })
  map.addLayer({
    id: COVERAGE_LINE_ID,
    type: 'line',
    source: COVERAGE_SOURCE_ID,
    filter: filters.hatch as FilterSpecification,
    layout: { visibility },
    paint: { 'line-color': '#4b5563', 'line-width': 1.25, 'line-opacity': 0.85 },
  })
}

function countyCoverageHits(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature[] {
  const layers = [COVERAGE_HATCH_ID, COVERAGE_TINT_ID].filter(id => {
    return !!map?.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  if (!layers.length) return []
  return map.queryRenderedFeatures([point.x, point.y], { layers })
}

function openCountyCoverage(props: Record<string, unknown>, lngLat: { lng: number; lat: number }) {
  const rows = coverageDetailRows(props)
  if (!rows) return
  panelToken += 1
  etToken += 1
  elevationToken += 1
  resetLidarSession()
  $('details-heading').textContent = rows[0]?.value || 'County'
  const host = $('details-content')
  host.replaceChildren()
  landPopup?.remove()
  zonePopupZone = null
  appendRecordRows(host, rows)
  clearLinks()
  appendInspectorActions(host, { spot: { lat: lngLat.lat, lon: lngLat.lng } })
  openSpot = null
  clearTempClickPinMarker()
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  if (selectedLand) setLandFlag(selectedLand, 'selected', false)
  selectedLand = null
  selection = null
  $('details').classList.add('open')
  writeHash()
}

function pickFeature(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature | null {
  const pointHit = topPoint(point)
  if (pointHit) return pointHit
  const layers = [...paintOf.keys()].filter(id => {
    if (id.endsWith('--raster')) return false
    const layer = paintOf.get(id)
    if (!layer || isWeatherLayer(layer.id) || isPointLayer(layer.id) || isOutlineLayer(layer.id) || isRegionalBoundaryLayer(layer.id) || isCanalLayer(layer.id, layer.sourceLayer) || isAccessSource(layer.sourceLayer) || !map.getLayer(id)) return false
    return map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  const hits = layers.length ? map.queryRenderedFeatures([point.x, point.y], { layers }) : []
  ensurePolygonStack()
  const overlapIds = uniquePolygonLayerIds(
    hits.filter(feature => feature.layer.type === 'fill').map(feature => feature.layer.id),
    id => paintOf.get(id)?.id,
    id => isPolygonStackLayer(registry.layers.find(layer => layer.id === id)),
  )
  const topPolygon = topPolygonLayerId(overlapIds, polygonStack)
  const stackedHits = topPolygon
    ? hits.filter(feature => paintOf.get(feature.layer.id)?.id === topPolygon || feature.layer.type !== 'fill')
    : hits
  const polygons: Array<{ item: maplibregl.MapGeoJSONFeature; area: number }> = []
  const parcels: Array<{ item: maplibregl.MapGeoJSONFeature; area: number }> = []
  const others: maplibregl.MapGeoJSONFeature[] = []
  for (const feature of stackedHits) {
    const layer = paintOf.get(feature.layer.id)
    if (!layer) continue
    if (isPouLayer(layer.id)) {
      polygons.push({ item: feature, area: pouFeatureArea(feature) })
    } else if (layer.sourceLayer === 'parcels') {
      const raw = feature.properties?.ac
      const area = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? Number.POSITIVE_INFINITY : Number(raw)
      parcels.push({ item: feature, area })
    } else {
      others.push(feature)
    }
  }
  // Canals stay available when every other layer is off. A grid, land, or water hit still wins.
  // A parcel wins over the county coverage polygon under the same pixel.
  const parcelHit = chooseHit(null, parcels, [])
  const countyHit = countyCoverageHits(point)[0] || null
  const curtailmentHit = others.find(feature => paintOf.get(feature.layer.id)?.id === CURTAILMENT_LAYER_ID) || null
  const otherHit = others.find(feature => paintOf.get(feature.layer.id)?.id !== CURTAILMENT_LAYER_ID) || others[0] || null
  // State trust leases are the same ground as the state's own parcels. With the toggle on, the lease wins the click.
  const leaseHit = others.find(feature => isTrustLeaseLayer(paintOf.get(feature.layer.id)?.id)) || null
  const mapped = parcelOverCounty([
    ...(parcelHit ? [{ kind: 'parcel' as const, item: parcelHit }] : []),
    ...(countyHit ? [{ kind: 'county' as const, item: countyHit }] : []),
    ...(otherHit ? [{ kind: 'other' as const, item: otherHit }] : []),
  ])
  return hitBeforeCanal(
    chooseHit(null, polygons, []) || curtailmentHit || leaseHit || mapped,
    canalAt(point),
  ) || outlinedAt(point, 'access') || outlinedAt(point, 'hunt') || regionalPolygonAt(point)
}

function regionalPolygonAt(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature | null {
  const layers = [...paintOf.keys()].filter(id => {
    const layer = paintOf.get(id)
    return !!layer && isRegionalBoundaryLayer(layer.id) && !!map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  if (!layers.length) return null
  const hits = map.queryRenderedFeatures([point.x, point.y], { layers })
  return hits.find(feature => feature.layer.type === 'fill') || hits[0] || null
}

async function identifyManager(lng: number, lat: number): Promise<boolean> {
  const layer = registry.layers.find(item => item.id === 'blm-sma')
  const url = pointQueryUrl('blm-sma', lng, lat)
  if (!layer || !url) return false
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return false
    const record = recordFromPayload('blm-sma', await res.json())
    if (!record) return false
    openDetails(layer, { ...record }, { place: { lon: lng, lat } })
    return true
  } catch {
    return false
  }
}

function outlinedAt(point: { x: number; y: number }, sourceLayer: 'hunt' | 'access'): maplibregl.MapGeoJSONFeature | null {
  const layers = [...paintOf.keys()].filter(id => {
    const layer = paintOf.get(id)
    return layer?.sourceLayer === sourceLayer && !!map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  if (!layers.length) return null
  const hits = map.queryRenderedFeatures([point.x, point.y], { layers })
  return hits.find(feature => feature.layer.type === 'fill') || hits[0] || null
}

function canalAt(point: { x: number; y: number }): maplibregl.MapGeoJSONFeature | null {
  const layers = [...paintOf.keys()].filter(id => {
    const layer = paintOf.get(id)
    return !!layer && isCanalLayer(layer.id, layer.sourceLayer) && !!map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  if (!layers.length) return null
  const hits = map.queryRenderedFeatures(pointHitBox(point.x, point.y, CANAL_HIT_PX), { layers })
  return hits.find(feature => feature.layer.type === 'line') || hits[0] || null
}

function renderedCanalAt(lng: number, lat: number): SpotFeature | null {
  if (!map) return null
  const point = map.project([lng, lat])
  const hit = canalAt(point)
  const layer = hit ? paintOf.get(hit.layer.id) : undefined
  if (!hit || !layer) return null
  return {
    layerId: layer.id,
    title: layer.title,
    sourceLayer: layer.sourceLayer,
    properties: { ...(hit.properties || {}) } as Record<string, unknown>,
  }
}

function refreshCanalStructureLabels(enabled: boolean) {
  const source = map?.getSource('canal-names') as maplibregl.GeoJSONSource | undefined
  if (!source || !map) return
  if (!enabled || selectedStateId() !== 'CO' || map.getZoom() < 13 || !map.getSource('src-co-pods')) {
    source.setData(emptyCollection())
    return
  }
  const center = map.getCenter()
  const hits = map.querySourceFeatures('src-co-pods', { sourceLayer: 'pods' })
  source.setData(canalStructureFeatures(hits.map(feature => ({
    name: (feature.properties || {}).o,
    coordinates: feature.geometry?.type === 'Point' ? feature.geometry.coordinates : null,
  })), { lon: center.lng, lat: center.lat }) as unknown as GeoJSON.FeatureCollection)
}

function clearLandHover() {
  if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
  hoveredLand = null
  hideLandPopupSoon()
}

function visibleFillPaintIds(): string[] {
  const ids: string[] = []
  for (const paintId of paintOf.keys()) {
    if (!map.getLayer(paintId)) continue
    const type = map.getLayer(paintId)?.type
    if (!isHoverableFillLayer(paintId, type)) continue
    if (map.getLayoutProperty(paintId, 'visibility') === 'none') continue
    ids.push(paintId)
  }
  return ids
}

function paintFillColor(layerId: string): unknown {
  if (!map.getLayer(layerId)) return undefined
  try {
    return map.getPaintProperty(layerId, 'fill-color')
  } catch {
    return undefined
  }
}

function removeVectorPolygonHover() {
  if (!map) return
  for (const id of [POLYGON_HOVER_VT_LINE, POLYGON_HOVER_VT_FILL]) {
    if (map.getLayer(id)) map.removeLayer(id)
  }
  polygonHoverVector = null
}

function clearGeoJsonPolygonHover() {
  const source = map.getSource(POLYGON_HOVER_SOURCE) as maplibregl.GeoJSONSource | undefined
  source?.setData(emptyHoverCollection())
}

function showVectorPolygonHover(polygon: NonNullable<HoverState['polygon']>) {
  const target = polygon.vector
  if (!target || !map.getSource(target.source)) return false
  clearGeoJsonPolygonHover()
  const action = vectorHoverAction(polygonHoverVector, polygon)
  const base = map.getLayer(polygon.layerId) ? map.getFilter(polygon.layerId) : undefined
  const filter = vectorHoverLayerFilter(base, target.filter) as maplibregl.FilterSpecification
  if (action === 'update' && map.getLayer(POLYGON_HOVER_VT_FILL) && map.getLayer(POLYGON_HOVER_VT_LINE)) {
    map.setFilter(POLYGON_HOVER_VT_FILL, filter)
    map.setFilter(POLYGON_HOVER_VT_LINE, filter)
    map.setPaintProperty(POLYGON_HOVER_VT_FILL, 'fill-color', polygon.fillColor)
    return true
  }
  removeVectorPolygonHover()
  // Sit just above the hovered layer's own paint so labels and later overlays stay readable,
  // matching where the GeoJSON hover overlay normally draws.
  const sourceLayer = target.sourceLayer ? { 'source-layer': target.sourceLayer } : {}
  map.addLayer({
    id: POLYGON_HOVER_VT_FILL,
    type: 'fill',
    source: target.source,
    ...sourceLayer,
    filter,
    paint: {
      'fill-color': polygon.fillColor,
      'fill-opacity': POLYGON_HOVER_FILL_OPACITY,
    },
  })
  map.addLayer({
    id: POLYGON_HOVER_VT_LINE,
    type: 'line',
    source: target.source,
    ...sourceLayer,
    filter,
    paint: {
      'line-color': POLYGON_HOVER_LINE_COLOR,
      'line-width': POLYGON_HOVER_LINE_WIDTH,
      'line-opacity': 1,
    },
  })
  polygonHoverVector = { source: target.source, sourceLayer: target.sourceLayer }
  return true
}

function writePolygonHover(next: HoverState) {
  polygonHover = next
  if (next.polygon && showVectorPolygonHover(next.polygon)) return
  removeVectorPolygonHover()
  // Never paint queryRenderedFeatures geometry for a tiled source: that chunk is a
  // tile-clipped rectangle, not the real polygon boundary.
  if (next.polygon?.vector) {
    clearGeoJsonPolygonHover()
    return
  }
  const source = map.getSource(POLYGON_HOVER_SOURCE) as maplibregl.GeoJSONSource | undefined
  if (!source) return
  source.setData(hoverCollection(next.polygon))
}

function clearPolygonHover() {
  writePolygonHover(clearHoverState())
  hidePolygonHoverReadout()
}

function hoverPolygonAt(point: { x: number; y: number }): boolean {
  const ids = visibleFillPaintIds()
  const hits = ids.length ? map.queryRenderedFeatures([point.x, point.y], { layers: ids }) : []
  ensurePolygonStack()
  const picked = pickHoverPolygon(hits, paintFillColor, layerId => polygonStackRank(polygonStack, layerId))
  writePolygonHover(hoverStateAfterMove(polygonHover, picked))
  const readout = polygonHoverReadoutAt(hits)
  if (readout) showPolygonHoverReadout(point, readout)
  else hidePolygonHoverReadout()
  return Boolean(picked)
}

function mountPolygonHoverLayers() {
  if (!map.getSource(POLYGON_HOVER_SOURCE)) {
    map.addSource(POLYGON_HOVER_SOURCE, { type: 'geojson', data: emptyHoverCollection() })
  }
  if (!map.getLayer(POLYGON_HOVER_FILL)) {
    map.addLayer({
      id: POLYGON_HOVER_FILL,
      type: 'fill',
      source: POLYGON_HOVER_SOURCE,
      paint: {
        'fill-color': ['coalesce', ['get', 'fill'], POLYGON_HOVER_FILL_FALLBACK],
        'fill-opacity': POLYGON_HOVER_FILL_OPACITY,
      },
    })
  }
  if (!map.getLayer(POLYGON_HOVER_LINE)) {
    map.addLayer({
      id: POLYGON_HOVER_LINE,
      type: 'line',
      source: POLYGON_HOVER_SOURCE,
      paint: {
        'line-color': POLYGON_HOVER_LINE_COLOR,
        'line-width': POLYGON_HOVER_LINE_WIDTH,
        'line-opacity': 1,
      },
    })
  }
}

function applyHover(point: { x: number; y: number }) {
  if (dropPinArmed) {
    map.getCanvas().style.cursor = 'crosshair'
    return
  }
  hoverPolygonAt(point)
  if (topPoint(point)) {
    hideZonePopup()
    if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
    hoveredPou = null
    clearLandHover()
    clearAccessHover()
    map.getCanvas().style.cursor = 'pointer'
    return
  }
  const hits = pouHitsAt(point)
  const next = pouStateId(smallestPou(hits))
  if (next !== hoveredPou) {
    if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
    hoveredPou = next
    if (hoveredPou) setPouFlag(hoveredPou, 'hover', true)
  }
  if (hoveredPou) {
    hideZonePopup()
    clearLandHover()
    clearAccessHover()
    map.getCanvas().style.cursor = 'pointer'
    return
  }
  const parcelIds = [...paintOf.keys()].filter(id => paintOf.get(id)?.sourceLayer === 'parcels' && map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none')
  const parcelHits = parcelIds.length ? map.queryRenderedFeatures([point.x, point.y], { layers: parcelIds }) : []
  const parcelHit = chooseHit(null, parcelHits.map(feature => {
    const raw = feature.properties?.ac
    const area = raw == null || raw === '' || !Number.isFinite(Number(raw)) ? Number.POSITIVE_INFINITY : Number(raw)
    return { item: feature, area }
  }), [])
  if (parcelHit) {
    hideZonePopup()
    const parcelLayer = paintOf.get(parcelHit.layer.id)
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
    hoveredLand = parcelLayer ? landRef(parcelLayer, parcelHit.properties as Record<string, unknown>, parcelHit.id) : null
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', true)
    clearAccessHover()
    // Hover only highlights, the same as public land and places of use. Click opens details.
    landPopup?.remove()
    map.getCanvas().style.cursor = 'pointer'
    return
  }
  const landIds = [...paintOf.keys()].filter(id => {
    const source = paintOf.get(id)?.sourceLayer
    return isLandSource(source) && source !== 'parcels' && map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  const landHits = landIds.length ? map.queryRenderedFeatures([point.x, point.y], { layers: landIds }) : []
  const landHit = landHits[0]
  const landLayer = landHit ? paintOf.get(landHit.layer.id) : undefined
  const ref = landLayer && landHit ? landRef(landLayer, landHit.properties as Record<string, unknown>, landHit.id) : null
  if (!sameLand(ref, hoveredLand)) {
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
    hoveredLand = ref
    if (hoveredLand) setLandFlag(hoveredLand, 'hover', true)
  }
  if (landLayer && landHit) {
    hideZonePopup()
    clearAccessHover()
    landPopup?.remove()
    map.getCanvas().style.cursor = 'pointer'
  } else {
    const accessHit = hoverAccessAt(point)
    const busy = plssHit(point) || canalAt(point) || accessHit
    if (busy) {
      hideZonePopup()
      hideLandPopupSoon()
      map.getCanvas().style.cursor = 'pointer'
    } else if (showZoneHover(point)) {
      map.getCanvas().style.cursor = 'pointer'
    } else if (countyCoverageHits(point).length || mapHasClickableFeature(point)) {
      hideZonePopup()
      hideLandPopupSoon()
      map.getCanvas().style.cursor = 'pointer'
    } else {
      hideZonePopup()
      hideLandPopupSoon()
      if (!polygonHover.polygon) map.getCanvas().style.cursor = ''
    }
  }
}

function plssHit(point: { x: number; y: number }): boolean {
  const ids = [...paintOf.keys()].filter(id => {
    return paintOf.get(id)?.sourceLayer === 'plss' && map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none'
  })
  return ids.length > 0 && map.queryRenderedFeatures([point.x, point.y], { layers: ids }).length > 0
}

function anchorsFromLoadedPou(rights: string[]): LngLat[] {
  const source = pouSource()
  if (!source) return []
  const features = map.querySourceFeatures(source, {
    sourceLayer: 'pou',
    filter: pouMatchFilter(rights) as FilterSpecification,
  })
  const seen = new Set<string>()
  const anchors: LngLat[] = []
  for (const feature of features) {
    const anchor = geometryAnchor(feature.geometry)
    if (!anchor) continue
    const key = `${anchor.lon.toFixed(4)},${anchor.lat.toFixed(4)}`
    if (seen.has(key)) continue
    seen.add(key)
    anchors.push(anchor)
  }
  return anchors
}

function renderLinkButtons(
  list: HTMLElement,
  status: HTMLElement,
  choices: Array<{ label: string; fly: () => void }>,
  empty: string,
) {
  list.replaceChildren()
  if (!choices.length) {
    status.hidden = false
    status.textContent = empty
    return
  }
  status.hidden = true
  for (const choice of choices) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'search-hit'
    button.textContent = choice.label
    button.addEventListener('click', choice.fly)
    list.append(button)
  }
}

function flyToRecord(lon: number, lat: number, zoom: number, done: () => void) {
  const target = Math.max(map.getZoom(), zoom)
  const center = map.getCenter()
  const same = Math.abs(center.lng - lon) < 1e-5 && Math.abs(center.lat - lat) < 1e-5 && Math.abs(map.getZoom() - target) < 0.05
  const finish = () => {
    if (map.isMoving()) {
      map.once('idle', finish)
      return
    }
    done()
  }
  if (same && map.areTilesLoaded()) {
    done()
    return
  }
  map.once('idle', finish)
  if (!same) map.flyTo({ center: [lon, lat], zoom: target })
}

function keepFocusVisible(anchor: LngLat) {
  if (!window.matchMedia('(max-width: 768px)').matches) return
  const rect = map.getCanvas().getBoundingClientRect()
  const sheetTop = window.innerHeight * 0.54
  const overlap = Math.max(0, rect.bottom - sheetTop)
  const visible = rect.height - overlap
  if (visible < 100) return
  const projected = map.project([anchor.lon, anchor.lat])
  const dy = projected.y - visible * 0.42
  if (Math.abs(dy) < 20) return
  map.panBy([0, dy], { duration: 200 })
}

function focusAnchor(
  props: Record<string, unknown>,
  focus: { geometry?: { type?: string; coordinates?: unknown } | null; place?: LngLat | null },
): LngLat | null {
  if (focus.place) return focus.place
  const fromGeometry = geometryAnchor(focus.geometry)
  if (fromGeometry) return fromGeometry
  const lon = Number(props.lon)
  const lat = Number(props.lat)
  if (Number.isFinite(lon) && Number.isFinite(lat)) return { lon, lat }
  return null
}

async function fillPouLinks(
  token: number,
  list: HTMLElement,
  status: HTMLElement,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null; id?: unknown },
  note: HTMLElement | null,
) {
  const mode = waterLayer('pou') ? placeLinkMode(waterLayer('pou') as RegistryLayer) : 'right'
  const linkMode: 'right' | 'wdid' = mode === 'wdid' ? 'wdid' : 'right'
  const rights = rightsOnPlace(props)
  const placeGid = pouFeatureGid(props, focus.id)
  if (!rights.length) {
    const wells = wellIds(props)
    const wellsLayer = registry.layers.find(item => item.sourceLayer === 'wells' && layerInViewport(item.state))
    if (wells.length && wellsLayer) {
      status.hidden = true
      list.replaceChildren()
      writeLinkNote(note, 'place', linkMode, EMPTY_LINKS)
      for (const id of wells) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = 'search-hit'
        button.textContent = `Well ${id}`
        button.addEventListener('click', () => {
          openDetails(wellsLayer, { id }, {})
        })
        list.append(button)
      }
      return
    }
    status.hidden = false
    status.textContent = placeSourceMessage({ state: activeState?.id || '', rights, wells })
      || (mode === 'wdid'
      ? 'This place has no structure number to follow.'
      : 'This place has no water right number to follow.')
    writeLinkNote(note, 'place', linkMode, EMPTY_LINKS)
    return
  }
  const areas = mode === 'wdid' ? areasForStructures(rights) : undefined
  const podIndex = await indexesFor(rights, 'p', areas)
  if (token !== linkToken) return
  const pods = podsForRights(rights, podIndex)
  let anchors: LngLat[] = []
  if (focus.place) anchors = [focus.place]
  else if (focus.geometry && (focus.geometry.type === 'Polygon' || focus.geometry.type === 'MultiPolygon')) {
    const anchor = geometryAnchor(focus.geometry)
    if (anchor) anchors = [anchor]
  }
  if (!anchors.length) {
    const placeIndex = await indexesFor(rights, 'u', areas)
    if (token !== linkToken) return
    anchors = placesForRights(rights, placeIndex)
  }
  if (!anchors.length) anchors = anchorsFromLoadedPou(rights)
  if (token !== linkToken) return
  setPouLinkFilter(pouSelectionFilter({ source: 'place', rights, gid: placeGid }) as FilterSpecification)
  renderDiversionRows(
    list,
    status,
    pods,
    anchors,
    mode === 'wdid'
      ? 'No diversion points for these structures are in the data on this map.'
      : 'No diversion points for these water rights are in the data on this map.',
    note,
    linkMode,
  )
  noteWaterTraceLinks({
    diversions: pods.map(pod => diversionFromPod(pod, props)),
    places: anchors.map(anchor => ({
      wr: rights[0],
      lon: anchor.lon,
      lat: anchor.lat,
      acres: positiveAcres(props.ac ?? props.a) ?? undefined,
    })),
  })
  if (rights.length) {
    const siblings = document.createElement('button')
    siblings.type = 'button'
    siblings.className = 'text-link'
    siblings.dataset.action = 'show-sibling-land'
    let showingAll = false
    const paint = () => {
      siblings.textContent = pouSiblingLandLabel(linkMode, showingAll)
    }
    paint()
    siblings.addEventListener('click', () => {
      showingAll = !showingAll
      setPouLinkFilter(pouSelectionFilter({
        source: showingAll ? 'siblings' : 'place',
        rights,
        gid: placeGid,
      }) as FilterSpecification)
      paint()
    })
    list.append(siblings)
  }
}

function showPlaceList(
  list: HTMLElement,
  status: HTMLElement,
  places: PouLink[],
  pod: PodLink | null,
  empty = 'No mapped land for this water right is on this map yet. Fields in view are outlined.',
  note: HTMLElement | null = null,
  mode: 'right' | 'wdid' = 'right',
) {
  const shown = places.slice(0, 40)
  const extra = places.length - shown.length
  const layer = waterLayer('pou')
  const data = pod ? linkCollection([pod], shown) : EMPTY_LINKS
  if (pod) setLinkData(data)
  writeLinkNote(note, 'diversion', mode, data)
  renderLinkButtons(
    list,
    status,
    layer ? placeChoices(shown).map(choice => ({
      label: choice.label,
      fly: () => {
        flyToRecord(choice.place.lon, choice.place.lat, 13, () => {
          const screen = map.project([choice.place.lon, choice.place.lat])
          const pouLayerId = waterLayer('pou')?.id
          const pouIds = visiblePaintIds(pouLayerId ? [pouLayerId] : [])
          const hits = pouIds.length ? map.queryRenderedFeatures([screen.x, screen.y], { layers: pouIds }) : []
          const hit = smallestPou(hits)
          if (hit) {
            openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry })
            return
          }
          const linked = statePrefix() === 'id'
            ? { wr: choice.place.wr }
            : { wrs: choice.place.wr, sid: choice.place.wr }
          openDetails(layer, linked, { place: choice.place })
        })
      },
    })) : [],
    empty,
  )
  if (extra > 0) {
    const more = document.createElement('p')
    more.className = 'fine'
    more.textContent = `Showing 40 of ${places.length} irrigated fields. The rest are outlined on the map.`
    list.append(more)
  }
}

async function fillPodLinks(
  token: number,
  list: HTMLElement,
  status: HTMLElement,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null },
  note: HTMLElement | null,
) {
  const mode = waterLayer('pods') ? placeLinkMode(waterLayer('pods') as RegistryLayer) : 'right'
  const linkMode: 'right' | 'wdid' = mode === 'wdid' ? 'wdid' : 'right'
  const wr = mode === 'wdid'
    ? (props.sid == null ? '' : String(props.sid).trim())
    : (props.wr == null ? '' : String(props.wr).trim())
  if (!wr) {
    status.textContent = mode === 'wdid'
      ? 'This diversion has no structure number to follow.'
      : 'This diversion has no water right number to follow.'
    writeLinkNote(note, 'diversion', linkMode, EMPTY_LINKS)
    return
  }
  const rights = [wr]
  const placeIndex = await indexesFor(rights, 'u', mode === 'wdid' ? areasForStructures(rights) : undefined)
  if (token !== linkToken) return
  let places = placesForRights(rights, placeIndex)
  const fromMap = geometryAnchor(focus.geometry)
  const lon = fromMap?.lon ?? (Number.isFinite(Number(props.lon)) ? Number(props.lon) : null)
  const lat = fromMap?.lat ?? (Number.isFinite(Number(props.lat)) ? Number(props.lat) : null)
  const owner = props.o == null || props.o === '' ? undefined : String(props.o)
  const pod: PodLink | null = lon == null || lat == null ? null : { wr, lon, lat, ...(owner ? { o: owner } : {}) }
  if (!places.length) {
    places = anchorsFromLoadedPou(rights).map(anchor => ({ wr, ...anchor }))
    if (!places.length) linkRefresh = { token, rights, pod: pod || { wr, lon: 0, lat: 0 }, list, status, note, mode: linkMode }
  }
  if (token !== linkToken) return
  setPouLinkFilter(pouSelectionFilter({ source: 'diversion', rights }) as FilterSpecification)
  const empty = mode === 'wdid'
    ? 'Colorado does not list irrigated land for this diversion.'
    : 'No mapped land for this water right is on this map yet. Fields in view are outlined.'
  showPlaceList(list, status, places, pod, empty, note, linkMode)
  noteWaterTraceLinks({
    diversions: pod ? [diversionFromPod(pod, props)] : [],
    places: places.map(place => ({ wr: place.wr, lon: place.lon, lat: place.lat })),
  })
}

function refreshLinkedPlaces() {
  const job = linkRefresh
  if (!job || job.token !== linkToken) return
  const places = anchorsFromLoadedPou(job.rights).map(anchor => ({ wr: job.rights[0] || job.pod.wr, ...anchor }))
  if (!places.length) return
  linkRefresh = null
  if (job.token !== linkToken || !job.list.isConnected) return
  setPouLinkFilter(pouSelectionFilter({ source: 'diversion', rights: job.rights }) as FilterSpecification)
  showPlaceList(
    job.list,
    job.status,
    places,
    job.pod.lon === 0 && job.pod.lat === 0 ? null : job.pod,
    undefined,
    job.note,
    job.mode,
  )
  noteWaterTraceLinks({
    diversions: job.pod.lon === 0 && job.pod.lat === 0 ? [] : [diversionFromPod(job.pod, waterTraceProps)],
    places: places.map(place => ({ wr: place.wr, lon: place.lon, lat: place.lat })),
  })
}

function sourceName(layer: RegistryLayer): string {
  const state = layer.state && layer.state.length === 2 ? layer.state : selectedStateId()
  return recordAgencyAttribution(layer, state, catalog.states)
}

function appendStateAgencyCite(host: HTMLElement, stateId = selectedStateId()) {
  const line = stateAgencyLine(stateId, catalog.states, registry.layers)
  if (!line) return
  const cite = document.createElement('p')
  cite.className = 'fine'
  cite.dataset.field = 'agency-attribution'
  cite.textContent = line
  host.append(cite)
}

function loadQuantities(basin: string): Promise<Record<string, RightQuantity>> {
  const pending = quantityCache.get(basin)
  if (pending) return pending
  const next = fetch(`/data/links/q${encodeURIComponent(basin)}.json`).then(async res => {
    if (!res.ok) return {}
    return parseQuantities(await res.json())
  }).catch(() => ({}))
  quantityCache.set(basin, next)
  return next
}

async function loadDisputes(): Promise<void> {
  if (!disputeLoad) {
    disputeLoad = fetch('/data/disputes.json').then(async res => {
      if (!res.ok) {
        disputeRecords = []
        disputeAboutSources = []
        return
      }
      const payload = await res.json() as { sources?: Array<{ title?: string; url?: string }> }
      disputeRecords = parseDisputeIndex(payload)
      disputeAboutSources = (payload.sources || [])
        .filter(source => source.title && source.url)
        .map(source => ({ title: String(source.title), url: String(source.url) }))
      renderAbout()
    }).catch(() => {
      disputeRecords = []
      disputeAboutSources = []
    })
  }
  await disputeLoad
}

async function loadCurtailments(): Promise<void> {
  if (!curtailmentLoad) {
    curtailmentLoad = loadCurtailmentCatalog().then(catalog => {
      curtailmentRecords = catalog.records
      syncCutoffControl()
      applyJuniorHighlight()
    }).catch(() => {
      curtailmentRecords = []
    })
  }
  await curtailmentLoad
}

function curtailmentChecked(): boolean {
  const layer = registry.layers.find(item => item.id === CURTAILMENT_LAYER_ID)
  if (!layer || !layerPublished(layer) || !layerInViewport(layer.state)) return false
  const input = document.querySelector<HTMLInputElement>(`input[data-layer="${CURTAILMENT_LAYER_ID}"]`)
  return input ? input.checked : layer.defaultOn
}

function mountCurtailment(): Promise<boolean> {
  const layer = registry.layers.find(item => item.id === CURTAILMENT_LAYER_ID)
  if (!layer || !map) return Promise.resolve(false)
  const sourceId = `src-${layer.id}`
  if (map.getSource(sourceId)) return Promise.resolve(true)
  if (!curtailmentMount) {
    curtailmentMount = (async () => {
      try {
        await loadCurtailments()
        if (!map) return false
        try {
          const image = curtailmentHatchImage()
          if (image && !map.hasImage(CURTAILMENT_HATCH_IMAGE)) map.addImage(CURTAILMENT_HATCH_IMAGE, image)
        } catch {
          /* hatch is optional; outlined fills still draw */
        }
        if (!map.getSource(sourceId)) {
          map.addSource(sourceId, {
            type: 'geojson',
            data: combinedCurtailmentCollection(curtailmentRecords) as maplibregl.GeoJSONSourceSpecification['data'],
            attribution: layer.attribution,
          })
        }
        const visible = curtailmentChecked()
        layer.styles.forEach((style, index) => {
          const paintId = `${layer.id}--${index}`
          if (map.getLayer(paintId)) return
          paintOf.set(paintId, layer)
          const paint = { ...style.paint }
          if (paint['fill-pattern'] === CURTAILMENT_HATCH_IMAGE && !map.hasImage(CURTAILMENT_HATCH_IMAGE)) {
            delete paint['fill-pattern']
            paint['fill-color'] = style.filter && JSON.stringify(style.filter).includes('mitigation_zone') ? '#0f766e' : '#1d4ed8'
            paint['fill-opacity'] = 0.18
          }
          map.addLayer({
            id: paintId,
            type: style.type,
            source: sourceId,
            paint,
            layout: { ...(style.layout || {}), visibility: visible ? 'visible' : 'none' },
            ...(style.minzoom != null ? { minzoom: style.minzoom } : {}),
            ...(style.maxzoom != null ? { maxzoom: style.maxzoom } : {}),
            ...(style.filter ? { filter: style.filter } : {}),
          } as maplibregl.LayerSpecification)
        })
        applyFilters()
        raisePointLayers()
        return true
      } catch {
        curtailmentMount = null
        return false
      }
    })()
  }
  return curtailmentMount
}

function syncCurtailmentLayer() {
  if (!mapLive) return
  if (!curtailmentChecked()) {
    for (const [paintId, owner] of paintOf) {
      if (owner.id !== CURTAILMENT_LAYER_ID || !map.getLayer(paintId)) continue
      map.setLayoutProperty(paintId, 'visibility', 'none')
    }
    return
  }
  void mountCurtailment().then(ok => {
    if (!ok) return
    const on = curtailmentChecked()
    for (const [paintId, owner] of paintOf) {
      if (owner.id !== CURTAILMENT_LAYER_ID || !map.getLayer(paintId)) continue
      map.setLayoutProperty(paintId, 'visibility', on ? 'visible' : 'none')
    }
    if (on) applyFilters()
  })
}

async function fillDisputes(host: HTMLElement, props: Record<string, unknown>, token: number) {
  await Promise.all([loadDisputes(), loadActivity()])
  if (token !== panelToken || !host.isConnected) return
  const rights = disputeRights(props)
  const chips = disputeChips(
    disputesForRights(disputeRecords, rights, props.st == null ? '' : String(props.st)),
    protestWindowsForRights(activityNotices, rights),
  )
  for (const stale of host.querySelectorAll('.dispute-marks')) {
    if (!stale.classList.contains('curtailment-marks')) stale.remove()
  }
  appendDisputeChips(host, chips)
}

async function fillCurtailments(
  host: HTMLElement,
  props: Record<string, unknown>,
  token: number,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null } = {},
) {
  await loadCurtailments()
  if (token !== panelToken || !host.isConnected) return
  const anchor = focusAnchor(props, focus)
  const inspect = inspectFromFeature(props, {
    lon: anchor?.lon ?? null,
    lat: anchor?.lat ?? null,
    state: anchor ? stateIdAt(anchor.lon, anchor.lat) : selectedStateId(),
  })
  const chips = curtailmentChips(curtailmentsForInspect(curtailmentRecords, inspect))
  const stale = host.querySelector('.curtailment-marks')
  if (stale) stale.remove()
  appendCurtailmentChips(host, chips)
}

function appendPriorityBanner(host: HTMLElement, stamp: PriorityStamp) {
  host.querySelector('.priority-banner')?.remove()
  const banner = document.createElement('section')
  banner.className = 'priority-banner'
  banner.dataset.priority = hasPriority(stamp) ? 'known' : 'missing'
  const kicker = document.createElement('p')
  kicker.className = 'priority-kicker'
  kicker.textContent = stamp.date ? 'Priority date' : (stamp.year != null ? 'Priority year' : 'Priority date')
  const date = document.createElement('p')
  date.className = 'priority-date'
  date.textContent = hasPriority(stamp) ? formatPriorityDate(stamp) : 'Looking up priority…'
  const year = document.createElement('p')
  year.className = 'priority-year'
  year.textContent = stamp.date
    ? `Priority year ${formatPriorityYear(stamp)}`
    : 'First in time, first in right'
  banner.append(kicker, date, year)
  host.prepend(banner)
}

async function lookupJoinedPriority(props: Record<string, unknown>): Promise<PriorityStamp> {
  let stamp = priorityFromProps(props)
  if (stamp.date && stamp.year != null) return stamp
  const rights = rightsForPriority(props)
  const basin = props.b == null || props.b === ''
    ? (rights[0] ? String(rights[0]).split('-')[0] : '')
    : String(props.b)
  if (basin) {
    try {
      const hits = await loadIndex('p', basin)
      stamp = mergePriority(stamp, lookupPriorityInHits(hits, rights))
    } catch {
      /* search index is optional */
    }
  }
  if (stamp.date && stamp.year != null) return stamp
  if (map) {
    const podLayer = waterLayer('pods')
    if (podLayer) {
      const paintIds = [...paintOf.keys()].filter(id => paintOf.get(id)?.id === podLayer.id && map.getLayer(id))
      if (paintIds.length) {
        const features = map.querySourceFeatures(`src-${podLayer.id}`, { sourceLayer: podLayer.sourceLayer || undefined })
        for (const feature of features) {
          const other = (feature.properties || {}) as Record<string, unknown>
          const otherRights = rightsForPriority(other)
          if (!rights.some(right => otherRights.includes(right))) continue
          stamp = mergePriority(stamp, priorityFromProps(other))
          if (stamp.date && stamp.year != null) return stamp
        }
      }
    }
  }
  const state = selectedStateId()
  const agencyStamps: PriorityStamp[] = [stamp]
  for (const right of rights.slice(0, 8)) {
    const url = agencyPriorityQuery(state, right)
    if (!url) continue
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
      if (!res.ok) continue
      agencyStamps.push(priorityFromAgencyPayload(await res.json()))
    } catch {
      /* agency lookup is optional */
    }
  }
  return mergePriority(stamp, agencyStamps.reduce((best, item) => mergePriority(best, item), stamp))
}

async function fillMissingPriority(host: HTMLElement, props: Record<string, unknown>, token: number) {
  const stamp = await lookupJoinedPriority(props)
  if (token !== panelToken || !host.isConnected) return
  if (hasPriority(stamp)) {
    props.pd = stamp.date || props.pd
    props.y = stamp.year ?? props.y
    appendPriorityBanner(host, stamp)
    const yearRow = host.querySelector('[data-field="pd"], [data-field="y"]')
    if (yearRow) {
      const label = yearRow.querySelector('strong')
      yearRow.replaceChildren()
      if (label) yearRow.append(label)
      else {
        const strong = document.createElement('strong')
        strong.textContent = 'Priority date: '
        yearRow.append(strong)
      }
      yearRow.append(document.createTextNode(formatPriorityDate(stamp)))
    } else {
      const row = document.createElement('p')
      row.dataset.field = stamp.date ? 'pd' : 'y'
      const label = document.createElement('strong')
      label.textContent = 'Priority date: '
      row.append(label, document.createTextNode(formatPriorityDate(stamp)))
      const banner = host.querySelector('.priority-banner')
      if (banner) banner.after(row)
      else host.prepend(row)
    }
    if (lastDossier?.rights?.[0] && !lastDossier.rights[0].priority) {
      lastDossier.rights[0].priority = formatPriorityDate(stamp)
    }
    return
  }
  const banner = host.querySelector('.priority-banner')
  if (banner) {
    const date = banner.querySelector('.priority-date')
    if (date) date.textContent = 'Priority date not published'
    const year = banner.querySelector('.priority-year')
    if (year) year.textContent = 'The linked water-right record has no priority year'
  }
}

function renderPlaceRights(host: HTMLElement, rows: readonly PlaceRightFacts[]) {
  host.querySelector('.place-rights')?.remove()
  const block = document.createElement('section')
  block.className = 'place-rights'
  const title = document.createElement('h3')
  title.textContent = `${rows.length} water rights on this place`
  block.append(title)
  const list = document.createElement('ol')
  for (const row of rows) {
    const item = document.createElement('li')
    item.dataset.wr = row.wr
    const heading = document.createElement('strong')
    heading.textContent = row.wr
    item.append(heading)
    const facts = document.createElement('p')
    facts.className = 'fine'
    const summary = placeRightSummary(row)
    facts.textContent = summary.startsWith(`${row.wr} · `)
      ? summary.slice(row.wr.length + 3)
      : 'Looking up this right’s priority, rate, volume, and status.'
    item.append(facts)
    list.append(item)
  }
  block.append(list)
  const anchor = host.querySelector('[data-field="wrs"], [data-field="n"], [data-field="wr"]')
  if (anchor) anchor.after(block)
  else host.prepend(block)
}

async function fillPlaceRights(host: HTMLElement, props: Record<string, unknown>, token: number) {
  const rights = rightsOnPlace(props)
  if (rights.length < 2) return
  renderPlaceRights(host, pairPlaceRights(props))
  const fromRight = basinOfRight(String(props.wr || props.wrs || rights[0] || ''))
  const basin = fromRight || (props.b == null || props.b === '' ? '' : String(props.b))
  let hits: SearchHit[] = []
  let quantities: Record<string, RightQuantity> = {}
  if (basin) {
    try { hits = await loadIndex('p', basin) } catch { hits = [] }
    if (activeState?.id === 'ID') {
      try { quantities = await loadQuantities(basin) } catch { quantities = {} }
    }
  }
  if (token !== panelToken || !host.isConnected) return
  const pods: Array<Record<string, unknown>> = []
  if (map) {
    const podLayer = waterLayer('pods')
    if (podLayer) {
      const paintIds = [...paintOf.keys()].filter(id => paintOf.get(id)?.id === podLayer.id && map.getLayer(id))
      if (paintIds.length) {
        const features = map.querySourceFeatures(`src-${podLayer.id}`, { sourceLayer: podLayer.sourceLayer || undefined })
        for (const feature of features) {
          const other = (feature.properties || {}) as Record<string, unknown>
          const otherRights = rightsOnPlace(other)
          const wr = other.wr == null ? '' : String(other.wr)
          if (rights.some(right => otherRights.includes(right) || right === wr)) pods.push(other)
        }
      }
    }
  }
  const rows = pairPlaceRights(props, { hits, quantities, pods })
  if (token !== panelToken || !host.isConnected) return
  renderPlaceRights(host, rows)
  if (lastDossier) {
    lastDossier.rights = rows.map(row => ({
      id: row.wr,
      priority: row.pd || (row.y != null ? String(row.y) : undefined),
      cfs: row.cfs == null ? undefined : String(row.cfs),
      af: row.af == null ? undefined : String(row.af),
    }))
  }
}

async function fillMissingQuantities(
  host: HTMLElement,
  props: Record<string, unknown>,
  addField: (key: string, value: unknown) => void,
) {
  if (activeState?.id !== 'ID') return
  if (props.cfs != null && props.cfs !== '' && props.af != null && props.af !== '') return
  const fromRight = basinOfRight(String(props.wr || props.wrs || ''))
  const basin = fromRight || (props.b == null || props.b === '' ? '' : String(props.b))
  if (!basin) return
  const quantities = quantityFor(await loadQuantities(basin), rightsOnPlace(props as Record<string, unknown>))
  if ((props.cfs == null || props.cfs === '') && quantities.cfs != null) addField('cfs', quantities.cfs)
  if ((props.af == null || props.af === '') && quantities.af != null) addField('af', quantities.af)
  const link = host.querySelector('.link-block')
  if (!link) return
  for (const key of ['cfs', 'af']) {
    const row = host.querySelector(`[data-field="${key}"]`)
    if (row) host.insertBefore(row, link)
  }
}

function appendAlsoHere(
  host: HTMLElement,
  layer: RegistryLayer,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null; id?: unknown },
) {
  if (!isPouLayer(layer.id) || !map) return
  let point = lastPouPickPoint
  if (!point) {
    const anchor = focusAnchor(props, focus)
    if (anchor) {
      const projected = map.project([anchor.lon, anchor.lat])
      point = { x: projected.x, y: projected.y }
    }
  }
  if (!point) return
  const hits = pouHitsAt(point)
  const current = { id: focus.id, properties: props, geometry: focus.geometry || null }
  const overlap = overlappingPous(hits, current)
  if (!overlap.larger.length && !overlap.smaller.length) return
  const block = document.createElement('div')
  block.className = 'also-here'
  const addGroup = (items: typeof overlap.larger, kind: 'larger' | 'smaller') => {
    if (!items.length) return
    const line = document.createElement('p')
    line.className = 'fine'
    const count = items.length
    line.append(document.createTextNode(
      count === 1 ? `Also here: 1 ${kind} area` : `Also here: ${count} ${kind} areas`,
    ))
    for (const item of items) {
      line.append(document.createTextNode(' · '))
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'text-link'
      button.textContent = item.label
      button.addEventListener('click', () => {
        const feature = item.feature
        openDetails(layer, (feature.properties || {}) as Record<string, unknown>, {
          geometry: feature.geometry as maplibregl.GeoJSONFeature['geometry'] | null,
          id: feature.id,
        })
      })
      line.append(button)
    }
    block.append(line)
  }
  addGroup(overlap.larger, 'larger')
  addGroup(overlap.smaller, 'smaller')
  host.append(block)
}

let waterTraceOn = true
let waterTraceKind: WaterTraceKind | null = null
let waterTraceProps: Record<string, unknown> = {}
let waterTraceClick: TraceLngLat | null = null
let waterTraceDiversions: TraceDiversion[] = []
let waterTracePlaces: TracePlace[] = []
let waterTraceCanals: TraceCanal[] = []
let waterTraceChain: WaterTraceChain | null = null

function waterTraceKindOf(layer: RegistryLayer): WaterTraceKind | null {
  if (isPouLayer(layer.id)) return 'pou'
  if (layer.id.endsWith('-pods')) return 'pod'
  if (layer.sourceLayer === 'canals' || layer.id === 'nhd-canals') return 'canal'
  return null
}

function diversionFromPod(pod: { wr: string; lon: number; lat: number; o?: string; src?: string }, props: Record<string, unknown>): TraceDiversion {
  const diversion: TraceDiversion = { wr: pod.wr, lon: pod.lon, lat: pod.lat }
  if (pod.o) diversion.o = pod.o
  if (pod.src) diversion.src = pod.src
  const sameRight = !props.wr || String(props.wr) === pod.wr || String(props.wrs || '').includes(pod.wr)
  if (sameRight) {
    const cfs = Number(props.cfs)
    const af = Number(props.af)
    if (Number.isFinite(cfs)) diversion.cfs = cfs
    if (Number.isFinite(af)) diversion.af = af
    const pd = props.pd != null && props.pd !== '' ? String(props.pd) : (props.y != null && props.y !== '' ? String(props.y) : '')
    if (pd) diversion.pd = pd
    if (!diversion.o && props.o) diversion.o = String(props.o)
    if (!diversion.src && props.src) diversion.src = String(props.src)
  }
  return diversion
}

function loadedTraceCanals(): TraceCanal[] {
  const view = currentViewBounds()
  const loaded = view
    ? canalsFromFeatures(waterMemory('nhd-canals').featuresInView(view, WATER_TILE_DEGREES, WATER_TILE_BUFFER) as Array<{ properties?: Record<string, unknown> | null; geometry?: { type?: string; coordinates?: unknown } | null }>)
    : []
  return [...waterTraceCanals, ...loaded]
}

function waterTraceArrowImage(): ImageData {
  const size = 32
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return new ImageData(size, size)
  ctx.clearRect(0, 0, size, size)
  ctx.fillStyle = '#0e7490'
  ctx.strokeStyle = '#ecfeff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(16, 3)
  ctx.lineTo(27, 27)
  ctx.lineTo(16, 21)
  ctx.lineTo(5, 27)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  return ctx.getImageData(0, 0, size, size)
}

function addWaterTraceLayers() {
  if (!map || map.getSource(WATER_TRACE_SOURCE)) return
  if (!map.hasImage(WATER_TRACE_ARROW_IMAGE)) {
    const image = waterTraceArrowImage()
    map.addImage(WATER_TRACE_ARROW_IMAGE, { width: image.width, height: image.height, data: image.data })
  }
  map.addSource(WATER_TRACE_SOURCE, { type: 'geojson', data: emptyTraceCollection() })
  map.addLayer({
    id: WATER_TRACE_CANAL_LAYER,
    type: 'line',
    source: WATER_TRACE_SOURCE,
    filter: ['==', ['get', 'kind'], 'canal'],
    paint: {
      'line-color': '#06b6d4',
      'line-width': 4.5,
      'line-opacity': 0.95,
    },
  })
  map.addLayer({
    id: WATER_TRACE_ARROW_LAYER,
    type: 'symbol',
    source: WATER_TRACE_SOURCE,
    filter: ['==', ['get', 'kind'], 'arrow'],
    layout: {
      'icon-image': WATER_TRACE_ARROW_IMAGE,
      'icon-rotate': ['get', 'bearing'],
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-size': 0.62,
    },
  })
}

function clearWaterTrace() {
  waterTraceKind = null
  waterTraceProps = {}
  waterTraceClick = null
  waterTraceDiversions = []
  waterTracePlaces = []
  waterTraceCanals = []
  waterTraceChain = null
  waterTraceOn = true
  const source = map?.getSource(WATER_TRACE_SOURCE) as maplibregl.GeoJSONSource | undefined
  source?.setData(emptyTraceCollection())
}

function paintWaterTrace() {
  const source = map?.getSource(WATER_TRACE_SOURCE) as maplibregl.GeoJSONSource | undefined
  if (!source) return
  if (!waterTraceChain || !waterTraceOn) {
    source.setData(emptyTraceCollection())
    return
  }
  source.setData(traceMapCollection(waterTraceChain, { show: true, click: waterTraceClick }))
}

function zoomToWaterPath() {
  if (!map || !waterTraceChain) return
  const bounds = traceBounds(waterTraceChain, waterTraceClick)
  if (!bounds) return
  const narrow = window.matchMedia('(max-width: 768px)').matches
  map.fitBounds([[bounds.west, bounds.south], [bounds.east, bounds.north]], {
    padding: narrow ? { top: 48, bottom: Math.round(window.innerHeight * 0.5), left: 24, right: 24 } : 56,
    maxZoom: 15,
    duration: 600,
  })
}

function renderWaterPathCard() {
  const host = document.querySelector<HTMLElement>('[data-water-path]')
  if (!host || !waterTraceChain) return
  host.replaceChildren()
  const title = document.createElement('h3')
  title.textContent = 'Water path (public records)'
  host.append(title)
  const list = document.createElement('ol')
  list.className = 'water-path-steps'
  for (const stage of waterTraceChain.stages) {
    const item = document.createElement('li')
    item.dataset.stage = stage.id
    item.className = stage.present ? 'is-present' : 'is-missing'
    const label = document.createElement('strong')
    label.textContent = stage.label
    const value = document.createElement('span')
    value.textContent = stage.lines.join(' · ')
    item.append(label, value)
    if (stage.id === 'diversion' && stage.present) {
      for (const diversion of waterTraceChain.diversions) {
        if (diversion.lon == null || diversion.lat == null) continue
        const zoom = document.createElement('button')
        zoom.type = 'button'
        zoom.className = 'text-link'
        zoom.textContent = waterTraceChain.diversions.length > 1 ? `Zoom to diversion ${diversion.wr}` : 'Zoom to diversion'
        zoom.addEventListener('click', () => {
          map.flyTo({ center: [diversion.lon!, diversion.lat!], zoom: Math.max(map.getZoom(), 14) })
        })
        item.append(zoom)
      }
    }
    if (stage.id === 'pou' && stage.present) {
      for (const place of waterTraceChain.places) {
        if (place.lon == null || place.lat == null) continue
        const zoom = document.createElement('button')
        zoom.type = 'button'
        zoom.className = 'text-link'
        zoom.textContent = 'Zoom to place of use'
        zoom.addEventListener('click', () => {
          map.flyTo({ center: [place.lon!, place.lat!], zoom: Math.max(map.getZoom(), 14) })
        })
        item.append(zoom)
        break
      }
    }
    list.append(item)
  }
  host.append(list)
  const actions = document.createElement('div')
  actions.className = 'water-path-actions'
  const trace = document.createElement('button')
  trace.type = 'button'
  trace.className = 'text-link'
  trace.dataset.action = 'trace-water-path'
  trace.setAttribute('aria-pressed', waterTraceOn ? 'true' : 'false')
  trace.textContent = waterTraceOn ? 'Hide water path trace' : 'Trace water path'
  trace.addEventListener('click', () => {
    waterTraceOn = !waterTraceOn
    paintWaterTrace()
    renderWaterPathCard()
  })
  const zoom = document.createElement('button')
  zoom.type = 'button'
  zoom.className = 'text-link'
  zoom.dataset.action = 'zoom-water-path'
  zoom.textContent = 'Zoom to full water path'
  zoom.addEventListener('click', () => zoomToWaterPath())
  actions.append(trace, zoom)
  host.append(actions)
}

function rebuildWaterTrace() {
  if (!waterTraceKind) return
  waterTraceChain = assembleWaterTrace({
    kind: waterTraceKind,
    props: waterTraceProps,
    diversions: waterTraceDiversions,
    places: waterTracePlaces,
    canals: loadedTraceCanals(),
    click: waterTraceClick,
  })
  renderWaterPathCard()
  paintWaterTrace()
}

function noteWaterTraceLinks(next: { diversions?: TraceDiversion[]; places?: TracePlace[] }) {
  if (!waterTraceKind) return
  if (next.diversions) waterTraceDiversions = next.diversions
  if (next.places) waterTracePlaces = next.places
  rebuildWaterTrace()
}

function appendWaterPath(
  host: HTMLElement,
  layer: RegistryLayer,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null; id?: unknown },
) {
  const kind = waterTraceKindOf(layer)
  if (!kind || !isWaterTraceLayer(layer.id) && kind !== 'canal') return
  waterTraceKind = kind
  waterTraceProps = props
  waterTraceOn = true
  waterTraceClick = focusAnchor(props, focus)
  waterTraceDiversions = []
  waterTracePlaces = []
  waterTraceCanals = kind === 'canal'
    ? canalsFromFeatures([{ properties: props, geometry: focus.geometry || null }])
    : []
  if (kind === 'pod' && waterTraceClick) {
    waterTraceDiversions = [diversionFromPod({
      wr: String(props.wr || props.sid || ''),
      lon: waterTraceClick.lon,
      lat: waterTraceClick.lat,
      ...(props.o ? { o: String(props.o) } : {}),
      ...(props.src ? { src: String(props.src) } : {}),
    }, props)]
  }
  if (kind === 'pou' && waterTraceClick) {
    waterTracePlaces = [{
      wr: String(props.wr || props.wrs || ''),
      lon: waterTraceClick.lon,
      lat: waterTraceClick.lat,
      ...(positiveAcres(props.ac ?? props.a) != null ? { acres: positiveAcres(props.ac ?? props.a)! } : {}),
      ...(props.gid != null && props.gid !== '' ? { gid: String(props.gid) } : {}),
    }]
  }
  const section = document.createElement('section')
  section.className = 'water-path'
  section.dataset.waterPath = '1'
  host.append(section)
  rebuildWaterTrace()
}

function openDetails(
  layer: RegistryLayer,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null; id?: unknown } = {},
) {
  const detailToken = ++panelToken
  etToken += 1
  elevationToken += 1
  resetLidarSession()
  const heading = $('details-heading')
  const stackedClaims = layer.id.split('--')[0] === MINING_CLAIMS_LAYER_ID ? miningClaimsFromProperties(props) : []
  heading.textContent = layer.sourceLayer === 'wells'
    ? 'Domestic well'
    : (stackedClaims.length > 1 ? miningClaimGridHeading(stackedClaims.length) : layer.title)
  if (isInfraPointLayer(layer.id)) {
    const facility = String(props.name || '').trim()
    if (facility) heading.textContent = facility
  }
  const host = $('details-content')
  host.replaceChildren()
  clearWaterTrace()
  landPopup?.remove()
  zonePopupZone = null
  if (layer.id === HARDINESS_LAYER_ID) {
    const copy = hardinessCopy(props.zone)
    if (copy) appendRecordRows(host, copy.rows)
    const note = document.createElement('p')
    note.className = 'fine'
    note.textContent = copy?.disclaimer || layer.disclaimer
    host.append(note)
  }
  if (layer.id === CURTAILMENT_LAYER_ID) {
    const stacked = recordsFromProperties(curtailmentRecords, props)
    const record = stacked[0] || recordFromProperties(curtailmentRecords, props)
    heading.textContent = stacked.length > 1
      ? `${stacked.length} ${kindLabel(record?.kind || 'curtailment_order').toLowerCase()}s`
      : (record?.title || String(props.title || layer.title))
    if (stacked.length > 1) {
      const count = document.createElement('p')
      count.className = 'fine'
      count.dataset.field = 'stacked-count'
      count.textContent = `${stacked.length} records share this area. Each order or call is listed below.`
      host.append(count)
      const list = document.createElement('div')
      list.className = 'curtailment-stack'
      for (const item of stacked) {
        const block = document.createElement('section')
        block.className = 'curtailment-stack-item'
        const title = document.createElement('h3')
        title.textContent = item.title
        const badge = document.createElement('p')
        badge.className = `curtailment-status curtailment-status-${item.status}`
        badge.textContent = statusLabel(item.status)
        block.append(title, badge)
        appendRecordRows(block, curtailmentDetailRows(item).filter(([label]) => label !== 'Title' && label !== 'Status').map(([label, value]) => ({ label, value })))
        if (item.sourceUrl) {
          const link = document.createElement('a')
          link.href = item.sourceUrl
          link.target = '_blank'
          link.rel = 'noopener noreferrer'
          link.textContent = 'Official order'
          block.append(link)
        }
        list.append(block)
      }
      host.append(list)
    } else if (record) {
      const badge = document.createElement('p')
      badge.className = `curtailment-status curtailment-status-${record.status}`
      badge.textContent = statusLabel(record.status)
      host.append(badge)
      appendRecordRows(host, curtailmentDetailRows(record).filter(([label]) => label !== 'Title' && label !== 'Status').map(([label, value]) => ({ label, value })))
      if (record.sourceUrl) {
        const link = document.createElement('a')
        link.href = record.sourceUrl
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = 'Official order'
        host.append(link)
      }
    }
  }
  if (layer.sourceLayer === 'plss') {
    const line = document.createElement('p')
    line.textContent = String(props.plss || props.label || layer.title)
    host.append(line)
  }
  if (layer.sourceLayer === 'canals') appendRecordRows(host, canalDetailRows(props))
  if (layer.id === String(SPRING_LAYER_ID)) appendRecordRows(host, springDetailRows(props))
  if (layer.id === 'nhd-streams') appendRecordRows(host, streamDetailRows(props))
  if (layer.id === 'nhd-waterbodies') appendRecordRows(host, waterbodyDetailRows(props))
  if (isWildlifeAccessSource(layer.sourceLayer) || isWildlifeAccessLayer(layer.id)) {
    appendRecordRows(host, wildlifeAccessDetailRows(props))
  }
  if (isAccessSource(layer.sourceLayer)) {
    appendRecordRows(host, accessDetailRows(props))
    const rules = safeHttpsUrl(props.href)
    const agencyPage = officialRecordUrl(layer.officialRecord, props)
    if (rules && rules !== agencyPage) {
      const link = document.createElement('a')
      link.href = rules
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = layer.sourceLayer === 'hunt' ? 'Unit page' : 'Rules'
      if (layer.sourceLayer !== 'hunt') noteControl(link, 'Rules for entering this area.')
      host.append(link)
    }
  }
  if (layer.id === TAX_LOTS_LAYER_ID || layer.sourceLayer === 'taxlots') {
    const taxState = lastMapPoint ? stateIdAt(lastMapPoint.lng, lastMapPoint.lat) : selectedStateId()
    const record = props.pid || props.assessed || props.land
      ? taxLotRecordFromProperties(props, taxState)
      : parseTaxLot(taxState, props)
    if (record) {
      appendRecordRows(host, taxLotRows(record))
      const note = document.createElement('p')
      note.className = 'fine'
      note.textContent = record.note || taxLotCoverageNote(taxState)
      host.append(note)
    } else {
      const note = document.createElement('p')
      note.className = 'fine'
      note.textContent = taxLotCoverageNote(taxState)
      host.append(note)
    }
  }
  if (isLandSource(layer.sourceLayer) && layer.sourceLayer !== 'taxlots') {
    appendRecordRows(host, landRecordRows(layer.sourceLayer, props))
    if (layer.sourceLayer === 'parcels') {
      const note = parcelGapNote(coverageByCounty, layer.state, props.cty, props.o)
      if (note) {
        const line = document.createElement('p')
        line.className = 'fine'
        line.textContent = note
        host.append(line)
      }
    }
  }
  const lidarAnchor = focusAnchor(props, focus)
  if (lidarAnchor && (layer.sourceLayer === 'parcels' || isLandSource(layer.sourceLayer))) {
    appendLidarLookup(host, lidarAnchor.lat, lidarAnchor.lon)
  }
  const order = ['wr', 'n', 'wrs', 'id', 'api', 'o', 'op', 'lease', 'pd', 'y', 'st', 'src', 'cfs', 'af', 'dv', 'u', 'use', 'ac', 'dep', 'swl', 'gpm', 'cty', 'd', 'b', 'div', 'name', 'au', 'note']
  const shown = new Set<string>()
  const addField = (key: string, value: unknown) => {
    if (layer.id === GAUGE_LAYER_ID || isLandSource(layer.sourceLayer) || isAccessSource(layer.sourceLayer) || isWildlifeAccessSource(layer.sourceLayer) || shown.has(key)) return
    if (layer.names === 'hide' && key === 'o') return
    if (key === 'wr' && props.wrs) return
    if (key === 'y' && props.pd) return
    if (key === 'n' && (props.n == null || Number(props.n) < 2)) return
    if (value == null || value === '') return
    shown.add(key)
    const row = document.createElement('p')
    row.dataset.field = key
    const label = document.createElement('strong')
    label.textContent = `${labelFor(key)}: `
    const text = formatField(key, value)
    row.append(label, document.createTextNode(text))
    host.append(row)
  }
  const placeRights = layer.id.endsWith('-pou') ? rightsOnPlace(props) : []
  const multiRightPlace = placeRights.length > 1
  if ((layer.id.endsWith('-pou') && !multiRightPlace) || layer.id.endsWith('-pods')) {
    appendPriorityBanner(host, priorityFromProps(props))
  }
  appendWaterPath(host, layer, props, focus)
  if (layer.id === GAUGE_LAYER_ID) appendGaugeDetails(host, props, detailToken)
  else if (isFieldOverlayLayer(layer.id)) appendFieldDetails(host, layer.id, props, detailToken)
  else if (isInfraLayer(layer.id)) appendRecordRows(host, infraDetailRows(layer.id, props))
  else if (isNationalOverlayLayer(layer.id)) appendRecordRows(host, nationalDetailRows(layer.id, props))
  else if (isEpaOverlayLayer(layer.id)) {
    if (layer.id.split('--')[0] === ECHO_LAYER_ID) appendEchoStatusCallout(host, props)
    appendRecordRows(host, epaDetailRows(layer.id, props).filter(row => row.label !== 'Why this color' && row.label !== 'Status'))
  }
  else if (isNaturalResourceLayer(layer.id)) {
    if (stackedClaims.length > 1) fillMiningClaimPicker(host, stackedClaims)
    else appendRecordRows(host, naturalResourceDetailRows(layer.id, props))
  }
  else if (isProMapLayer(layer.id)) appendRecordRows(host, proMapDetailRows(layer.id, props))
  else if (isWave2Layer(layer.id)) appendRecordRows(host, wave2DetailRows(layer.id, props))
  else if (isNortheastLayer(layer.id) && (layer.id === 'pa-oil-gas' || layer.id === 'ny-oil-gas')) appendRecordRows(host, northeastDetailRows(layer.id, props))
  else if (isZoningLayer(layer.id)) appendRecordRows(host, zoningDetailRows(props))
  else if (isTrustLeaseLayer(layer.id)) appendTrustLeaseDetails(host, props)
  else if (layer.id !== CURTAILMENT_LAYER_ID) {
    for (const key of order) {
      if (multiRightPlace && (key === 'pd' || key === 'y' || key === 'cfs' || key === 'af' || key === 'st')) continue
      addField(key, props[key])
    }
  }
  if (multiRightPlace) {
    void fillPlaceRights(host, props, detailToken)
  } else if (layer.id.endsWith('-pou') || layer.id.endsWith('-pods')) {
    void fillMissingQuantities(host, props, addField)
    void fillMissingPriority(host, props, detailToken)
  }
  clearLinks()
  const token = linkToken
  const mode = placeLinkMode(layer)
  if (mode !== 'none' && (isPouLayer(layer.id) || layer.id.endsWith('-pods'))) {
    const onPlace = isPouLayer(layer.id)
    const block = document.createElement('section')
    block.className = 'link-block'
    const title = document.createElement('h3')
    title.id = 'link-heading'
    title.textContent = onPlace ? 'Where the water is taken' : 'Where the water is used'
    const note = document.createElement('p')
    note.className = 'fine'
    note.hidden = true
    const status = document.createElement('p')
    status.className = 'fine'
    status.textContent = 'Looking up linked records…'
    const list = document.createElement('div')
    list.className = 'link-list'
    list.setAttribute('aria-labelledby', 'link-heading')
    block.append(title, note, status, list)
    host.append(block)
    const failed = () => {
      if (token !== linkToken || !status.isConnected) return
      status.textContent = 'The linked records could not be loaded.'
    }
    if (isPouLayer(layer.id)) void fillPouLinks(token, list, status, props, focus, note).catch(failed)
    else void fillPodLinks(token, list, status, props, focus, note).catch(failed)
  }
  appendAlsoHere(host, layer, props, focus)
  appendClickInspection(host, layer, props, focus, detailToken)
  void fillDisputes(host, props, detailToken)
  if (layer.id !== CURTAILMENT_LAYER_ID && (layer.id.endsWith('-pou') || layer.id.endsWith('-pods') || layer.id.endsWith('-wells'))) {
    void fillCurtailments(host, props, detailToken, focus)
  }
  const etAnchor = focusAnchor(props, focus)
  if (isPouLayer(layer.id) && etAnchor) {
    appendWaterUse(host, etToken, {
      lng: etAnchor.lon,
      lat: etAnchor.lat,
      ring: outerRing(focus.geometry),
      acres: positiveAcres(props.ac ?? props.a),
      placeId: placeEtId(layer.id, props, focus.id),
    })
  }
  const infraHref = isInfraLayer(layer.id)
    ? infraOfficialHref(layer.id, props)
    : (isNationalOverlayLayer(layer.id) ? nationalOfficialHref(props) : (isEpaOverlayLayer(layer.id) ? epaOfficialHref(props) : (isNaturalResourceLayer(layer.id) ? naturalResourceOfficialHref(layer.id, props) : (isProMapLayer(layer.id) ? proMapOfficialHref(layer.id, props) : (isWave2Layer(layer.id) ? wave2OfficialHref(layer.id, props) : '')))))
  const trustHref = isTrustLeaseLayer(layer.id) ? trustLeaseOfficialHref(props) : ''
  const zoningHref = isZoningLayer(layer.id) && typeof props.href === 'string' ? props.href : ''
  const href = layer.id === GAUGE_LAYER_ID || layer.id === CURTAILMENT_LAYER_ID
    ? null
    : (infraHref || trustHref || zoningHref || officialRecordUrl(layer.officialRecord, props))
  if (href) {
    const link = document.createElement('a')
    link.href = href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    const featureRules = isAccessSource(layer.sourceLayer) && safeHttpsUrl(props.href) && safeHttpsUrl(props.href) !== href
    link.textContent = !featureRules && (layer.sourceLayer === 'access' || layer.sourceLayer === 'manager')
      ? 'Rules'
      : (layer.id.split('--')[0] === ECHO_LAYER_ID ? 'EPA Detailed Facility Report' : 'Official record')
    if (link.textContent === 'Rules') noteControl(link, 'Rules for entering this area.')
    host.append(link)
  }
  openSpot = null
  clearTempClickPinMarker()
  const here = focusAnchor(props, focus)
  const watchId = layer.id === CURTAILMENT_LAYER_ID || props.wr == null || props.wr === '' ? '' : String(props.wr)
  appendInspectorActions(host, {
    spot: here,
    star: watchId ? {
      kind: 'right',
      id: watchId,
      label: watchId,
      added: new Date().toISOString().slice(0, 10),
    } : null,
  })
  const cite = document.createElement('p')
  cite.className = 'fine'
  cite.textContent = sourceName(layer)
  host.append(cite)
  void appendPublishedAccounting(host, detailToken, focusLonLat(props, focus), props)
  host.classList.add('dossier-card')
  lastDossier = dossierFromRecord(layer, props)
  void enrichRecordDossier(host, props, focus)
  $('details').classList.add('open')
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = isPouLayer(layer.id) ? pouStateId({ id: focus.id, properties: props }) : null
  if (selectedPou) setPouFlag(selectedPou, 'selected', true)
  if (selectedLand) setLandFlag(selectedLand, 'selected', false)
  selectedLand = landRef(layer, props, focus.id)
  if (selectedLand) setLandFlag(selectedLand, 'selected', true)
  const key = selectionKey(layer, props)
  selection = key ? { layer: layer.id, key } : null
  writeHash()
  const anchor = focusAnchor(props, focus)
  if (anchor) keepFocusVisible(anchor)
}

function dossierFromRecord(layer: RegistryLayer, props: Record<string, unknown>): DossierFacts {
  const wr = props.wr == null ? '' : String(props.wr)
  const owner = props.o == null ? '' : String(props.o)
  const acres = props.ac == null || props.ac === '' ? '' : String(props.ac)
  const stamp = priorityFromProps(props)
  const year = formatPriorityDate(stamp)
  const facts: DossierFacts = {
    title: wr || owner || layer.title,
    owner: owner || undefined,
    acres: acres || undefined,
  }
  const listed = rightsOnPlace(props)
  if (listed.length > 1) {
    facts.rights = listed.map(id => ({ id }))
  } else if (wr) {
    facts.rights = [{
      id: wr,
      owner: owner || undefined,
      priority: year || undefined,
      cfs: props.cfs == null || props.cfs === '' ? undefined : String(props.cfs),
      af: props.af == null || props.af === '' ? undefined : String(props.af),
    }]
  }
  const href = officialRecordUrl(layer.officialRecord, props)
  if (href) facts.links = [{ label: 'Official record', href }]
  return facts
}

async function enrichSpotDossier(lat: number, lng: number, collected: SpotFeature[]) {
  await loadCurtailments()
  if (!openSpot || openSpot.lat !== lat || openSpot.lng !== lng || !lastDossier) return
  const rights = collected.flatMap(feature => {
    const wr = feature.properties.wr || feature.properties.wrs
    return wr ? [String(wr)] : []
  })
  const inspect = {
    rights,
    state: stateIdAt(lng, lat),
    basin: '',
    lon: lng,
    lat,
    priorityDate: null as string | null,
    priorityYear: null as number | null,
  }
  const hits = curtailmentsForInspect(curtailmentRecords, inspect)
  lastDossier.curtailment = hits.length
    ? hits.map(record => `${record.title} (${record.status}${record.priorityCutoff ? `, cutoff ${record.priorityCutoff}` : ''})`).join('; ')
    : undefined
  const host = document.getElementById('details-content')
  if (host && hits.length && !host.querySelector('.curtailment-marks')) {
    const badge = document.createElement('p')
    badge.className = `curtailment-status curtailment-status-${hits[0].status}`
    badge.textContent = hits[0].status === 'active' ? 'Active curtailment / call' : hits[0].title
    host.prepend(badge)
  }
  const disputes = disputesForRights(disputeRecords, rights, stateIdAt(lng, lat))
  if (disputes.length) lastDossier.disputes = disputes.map(item => item.caseNumber || item.detail || item.wr)
}

async function enrichRecordDossier(
  host: HTMLElement,
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: LngLat | null },
) {
  await Promise.all([loadCurtailments(), loadDisputes()])
  if (!lastDossier || !host.isConnected) return
  const anchor = focusAnchor(props, focus)
  const inspect = inspectFromFeature(props, {
    lon: anchor?.lon ?? null,
    lat: anchor?.lat ?? null,
    state: anchor ? stateIdAt(anchor.lon, anchor.lat) : selectedStateId(),
  })
  const hits = curtailmentsForInspect(curtailmentRecords, inspect)
  if (hits.length) {
    const junior = hits.some(record => record.status === 'active' && juniorToCutoffYear(inspect.priorityYear, record.priorityCutoff, inspect.priorityDate))
    lastDossier.curtailment = `${hits[0].title} (${hits[0].status}${hits[0].priorityCutoff ? `, cutoff ${hits[0].priorityCutoff}` : ''})${junior ? '. Junior to cutoff.' : ''}`
  }
  const disputes = disputesForRights(disputeRecords, disputeRights(props), anchor ? stateIdAt(anchor.lon, anchor.lat) : selectedStateId())
  if (disputes.length) lastDossier.disputes = disputes.map(item => item.caseNumber || item.detail || item.wr)
}

function panelSummaryText(): string {
  if (lastDossier) return formatDossierSummary(lastDossier)
  const heading = $('details-heading').textContent || 'Record'
  const body = ($('details-content').innerText || '').trim()
  return body ? `${heading}\n${body}` : heading
}

/**
 * Raw USGS 1m LiDAR downloads sit in a quiet collapsed footer at the bottom of the right panel,
 * outside the scrolling click card, so they never crowd the clicked feature or Layers at this spot.
 * `host` is the click card that asked for the lookup; the footer is only shown while that card is mounted.
 */
function appendLidarLookup(host: HTMLElement, lat: number, lng: number) {
  const footer = document.getElementById('details-lidar-footer')
  if (!footer || !host.isConnected) return
  const block = document.createElement('details')
  block.className = 'lidar-lookup'
  const heading = document.createElement('summary')
  heading.className = 'lidar-heading'
  heading.textContent = LIDAR_DOWNLOADS_HEADING
  const body = document.createElement('div')
  body.className = 'lidar-lookup-body'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'text-link'
  button.textContent = LIDAR_BUTTON
  const status = document.createElement('p')
  status.className = 'fine'
  status.setAttribute('role', 'status')
  status.hidden = true
  const list = document.createElement('div')
  list.className = 'lidar-results'
  const gen = ++lidarToken
  button.addEventListener('click', () => {
    button.disabled = true
    button.hidden = true
    status.hidden = false
    status.textContent = LIDAR_LOOKUP_STATUS
    list.replaceChildren()
    void fetchLidarProducts(lng, lat).then(result => {
      if (gen !== lidarToken || !block.isConnected) return
      renderLidarResults(status, list, result)
    }).catch(() => {
      if (gen !== lidarToken || !block.isConnected) return
      renderLidarResults(status, list, null)
    })
  })
  body.append(button, status, list)
  block.append(heading, body)
  footer.replaceChildren(block)
  footer.hidden = false
  lidarFooterToken = panelToken
}

function renderLidarResults(status: HTMLElement, list: HTMLElement, result: { dem: LidarProduct[]; lpc: LidarProduct[] } | null) {
  list.replaceChildren()
  const dem = result?.dem || []
  const lpc = result?.lpc || []
  const message = lidarProductStatus(result)
  if (message) {
    status.hidden = false
    status.textContent = message
  } else {
    status.hidden = true
    status.textContent = ''
  }
  appendLidarGroup(list, '1-meter DEM', dem)
  appendLidarGroup(list, 'LiDAR point cloud', lpc)
  const note = document.createElement('p')
  note.className = 'fine'
  note.textContent = LIDAR_OVERLAY_NOTE
  list.append(note)
}

function appendLidarGroup(list: HTMLElement, heading: string, products: LidarProduct[]) {
  if (!products.length) return
  const title = document.createElement('h3')
  title.className = 'lidar-heading'
  title.textContent = heading
  const items = document.createElement('ul')
  items.className = 'lidar-list'
  for (const product of products) {
    const item = document.createElement('li')
    const link = document.createElement('a')
    link.href = product.href
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = product.title
    const meta = document.createElement('p')
    meta.className = 'fine'
    meta.textContent = lidarSummaryLine(product)
    item.append(link, meta)
    items.append(item)
  }
  list.append(title, items)
}

function closeDetails() {
  elevationToken += 1
  resetLidarSession()
  lastDossier = null
  openSpot = null
  clearTempClickPinMarker()
  $('details').classList.remove('open')
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  if (selectedLand) setLandFlag(selectedLand, 'selected', false)
  selectedLand = null
  selection = null
  clearLinks()
  clearWaterTrace()
  writeHash()
}

function coveredStateIds(): string[] {
  return catalog.states.map(item => item.id)
}

/** Census outlines for every published state, above imagery and land-manager
 * tiles and above filled data, with point symbols raised back above the line.
 */
function mountStateBorders() {
  if (!map || map.getSource(STATE_BORDER_SOURCE)) return
  const ids = coveredStateIds()
  map.addSource(STATE_BORDER_SOURCE, {
    type: 'geojson',
    data: STATE_BORDER_URL,
    attribution: STATE_BORDER_ATTRIBUTION,
  })
  for (const layer of stateBorderLayers(selectedStateId(), ids)) {
    map.addLayer(layer as maplibregl.LayerSpecification)
  }
}

function syncStateBorders() {
  if (!map?.getLayer(STATE_BORDER_LINE)) return
  const ids = coveredStateIds()
  const selected = selectedStateId()
  map.setFilter(STATE_BORDER_CASING, stateBorderFilter(ids) as maplibregl.FilterSpecification)
  map.setFilter(STATE_BORDER_LINE, stateBorderFilter(ids) as maplibregl.FilterSpecification)
  map.setFilter(STATE_BORDER_CASING_SELECTED, selectedBorderFilter(selected, ids) as maplibregl.FilterSpecification)
  map.setFilter(STATE_BORDER_LINE_SELECTED, selectedBorderFilter(selected, ids) as maplibregl.FilterSpecification)
}

let terrain3d: TerrainState = defaultTerrainState()
type TerrainTarget = Parameters<typeof toggleTerrain>[0]

function setTerrain3d(next: TerrainState) {
  terrain3d = next
  syncTerrainControls(document, terrain3d)
  syncRadarMode()
  syncCloudMode()
}

function wireTerrain3d() {
  const button = document.getElementById('terrain-3d-toggle')
  const slider = document.getElementById('terrain-3d-exaggeration') as HTMLInputElement | null
  const rail = bindMapStylePopover(document)
  wireLidarMenu()
  watchLidarFooterOwner()
  wireLandManagersOverlay()
  button?.addEventListener('click', () => {
    void mapReady.then(() => {
      const want = Boolean(rail?.isTerrainOpen())
      if (want !== terrain3d.enabled) {
        setTerrain3d(toggleTerrain(map as unknown as TerrainTarget, terrain3d, want))
      }
    })
  })
  let terrainSlideFrame = 0
  const onSlide = (input: HTMLInputElement) => {
    setTerrain3d(setTerrainExaggeration(terrain3d, input.value))
    if (!terrain3d.enabled || terrainSlideFrame) return
    terrainSlideFrame = requestAnimationFrame(() => {
      terrainSlideFrame = 0
      if (terrain3d.enabled) applyTerrain(map as unknown as TerrainTarget, terrain3d)
    })
  }
  slider?.addEventListener('input', () => onSlide(slider))
  const popSlider = document.getElementById('terrain-3d-exaggeration-popover') as HTMLInputElement | null
  popSlider?.addEventListener('input', () => onSlide(popSlider))
  const check = document.getElementById('terrain-3d-check') as HTMLInputElement | null
  check?.addEventListener('change', () => {
    const want = check.checked
    void mapReady.then(() => {
      setTerrain3d(toggleTerrain(map as unknown as TerrainTarget, terrain3d, want))
    })
  })
  syncTerrainControls(document, terrain3d)
}

function buildMap() {
  mapReady = new Promise<void>(resolve => { resolveMap = resolve })
  map = new maplibregl.Map({
    container: 'map',
    bounds: activeState?.bounds || [[-125, 24], [-66, 49]],
    fitBoundsOptions: { padding: 24 },
    maxZoom: 16,
    maxPitch: MAP_MAX_PITCH,
    maxTileCacheSize: 32,
    maxTileCacheZoomLevels: 2,
    attributionControl: { compact: true },
    style: {
      version: 8,
      glyphs: PLSS_GLYPHS,
      sources: {
        satellite: {
          type: 'raster',
          tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: 'Imagery © Esri',
        },
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap',
        },
        terrain: {
          type: 'raster',
          tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: 'Terrain © Esri',
        },
      },
      layers: [
        { id: 'basemap-satellite', type: 'raster', source: 'satellite' },
        { id: 'basemap-osm', type: 'raster', source: 'osm', layout: { visibility: 'none' } },
        { id: 'basemap-terrain', type: 'raster', source: 'terrain', layout: { visibility: 'none' } },
      ],
    },
  })
  map.on('error', event => handleMapError(event, error => {
    if (isAppOffline()) {
      setOfflineLayerNote(OFFLINE_LAYER_NOTE)
      return
    }
    console.error(error)
  }))
  map.addControl(new CompassControl(), 'top-right')
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
  map.addControl(new PlaceControls(), 'top-right')
  document.getElementById('locate-me')?.addEventListener('click', () => { void locateMe() })
  wireLabelsToggle()
  wireWeatherToggle()
  syncReferenceLabels()
  syncWeatherChrome()
  // Basemap switches keep the style, but re-apply if a style reload drops the source.
  map.on('styledata', () => {
    // A style reload drops the radar plane; put it back when 3D and radar are both on.
    ensureWeatherDoubleBuffers()
    syncRadarMode()
    syncCloudMode()
    if (!terrain3d.enabled) return
    restoreTerrainAfterStyleChange(map as unknown as TerrainTarget, terrain3d)
  })
  map.getCanvas().addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    if (terrain3d.enabled) setTerrain3d(setTerrainEnabled(terrain3d, false))
  })
  const collapseAttrib = () => {
    document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
  }
  map.on('load', collapseAttrib)
  map.once('idle', collapseAttrib)
  window.setTimeout(collapseAttrib, 800)
  landPopup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    maxWidth: '16rem',
    className: 'record-popup',
    anchor: 'bottom',
    offset: 12,
  })
  landPopup.on('open', () => {
    const el = landPopup?.getElement()
    if (!el || el.dataset.bound) return
    el.dataset.bound = '1'
    el.addEventListener('mouseenter', () => { overLandPopup = true })
    el.addEventListener('mouseleave', () => {
      overLandPopup = false
      hideLandPopupSoon()
    })
  })
    map.on('load', () => {
    mapLive = true
    drawTempClickPin()
    fieldImports?.onMapReady()
    mountLabelLayers(map as never)
    syncReferenceLabels()
    // Data layers arrive after load; keep the names on top of them.
    map.on('idle', () => { raiseLabels(map as never) })
    if (lidarOverlay.active) syncLidarOverlay()
    const underlay = (layer: RegistryLayer) => layer.service?.stack === 'under'
    const drawOrder = [
      ...registry.layers.filter(underlay),
      ...registry.layers.filter(layer => layer.sourceLayer === 'plss' && !underlay(layer)),
      ...registry.layers.filter(layer => isLandSource(layer.sourceLayer) && !underlay(layer)),
      ...registry.layers.filter(layer => layer.sourceLayer !== 'plss' && !isLandSource(layer.sourceLayer) && !underlay(layer)),
    ]
    for (const layer of withCountyCoverageBeforeParcels(drawOrder)) {
      if (layer === 'county-coverage') {
        addCountyCoverageLayers()
        continue
      }
      if (!layerPublished(layer)) continue
      if (layer.lazy) continue
      const fixtureLayer = fixtureParcel() && layer.id === 'ut-parcels'
      const stage2Layer = stage2Fixture() && (layer.kind === 'vector' || layer.kind === 'geojson' || layer.kind === 'service')
      let vectorSource = true
      if (fixtureLayer || stage2Layer) {
        map.addSource(`src-${layer.id}`, {
          type: 'geojson',
          data: fixtureLayer ? '/data/fixtures/parcel.geojson' : '/data/fixtures/stage2.geojson',
          ...(layer.sourceLayer === 'parcels' || isPouLayer(layer.id) ? { promoteId: 'gid' } : {}),
        })
        vectorSource = false
      } else if (layer.kind === 'service' && layer.service?.mode === 'raster' && layer.service.tiles) {
        map.addSource(`src-${layer.id}`, {
          type: 'raster',
          tiles: [layer.service.tiles],
          tileSize: 256,
          ...(layer.service.maxzoom != null ? { maxzoom: layer.service.maxzoom } : {}),
          ...(layer.service.stack === 'under' && layer.attribution ? { attribution: layer.attribution } : {}),
        })
        const paintId = `${layer.id}--raster`
        paintOf.set(paintId, layer)
        const weatherRaster = layer.id === RADAR_LAYER_ID || layer.id === GOES_CLOUDS_LAYER_ID
        map.addLayer({
          id: paintId,
          type: 'raster',
          source: `src-${layer.id}`,
          layout: { visibility: layer.defaultOn ? 'visible' : 'none' },
          paint: {
            ...(layer.service.opacity != null ? { 'raster-opacity': layer.service.opacity } : {}),
            ...(weatherRaster ? { 'raster-fade-duration': 0, 'raster-opacity-transition': { duration: 0, delay: 0 } } : {}),
          },
          ...(layer.service.minzoom != null
            ? { minzoom: layer.service.minzoom }
            : layer.styles[0]?.minzoom != null ? { minzoom: layer.styles[0].minzoom } : {}),
        })
        if (weatherRaster) addWeatherBufferSlot(layer, 'b')
        continue
      } else if (layer.kind === 'service' && layer.service?.mode === 'viewport') {
        const promoteId = huntGeoJsonPromoteId(layer.sourceLayer)
          || (layer.sourceLayer === 'parcels' || layer.sourceLayer === 'publicland' ? 'gid' : undefined)
          || (layer.sourceLayer === 'taxlots' ? 'pid' : undefined)
        map.addSource(`src-${layer.id}`, {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          ...(promoteId ? { promoteId } : {}),
        })
        vectorSource = false
      } else if (layer.kind === 'vector' && layer.tilePath && layer.sourceLayer) {
        // Land archives already encode gid as the feature id and omit the gid property,
        // so promoting a missing gid would wipe the id and break hover. Parcel tiles
        // keep gid as a property (and tippecanoe may not have used it as the feature
        // id when the values were strings), so promote it here.
        const promoteId = isPouLayer(layer.id)
          ? { pou: 'gid' }
          : layer.sourceLayer === 'parcels'
            ? 'gid'
            : undefined
        map.addSource(`src-${layer.id}`, {
          type: 'vector',
          url: tileUrl(layer.tilePath),
          ...(promoteId ? { promoteId } : {}),
        })
      } else if (layer.kind === 'geojson' && layer.dataPath) {
        map.addSource(`src-${layer.id}`, { type: 'geojson', data: layer.dataPath })
      } else {
        continue
      }
      layer.styles.forEach((style, index) => {
        const paintId = `${layer.id}--${index}`
        paintOf.set(paintId, layer)
        const spec = {
          id: paintId,
          type: style.type,
          source: `src-${layer.id}`,
          paint: parcelOwnershipPaint(layer, style.type, style.paint),
          layout: { ...(style.layout || {}), visibility: (stage2Layer && STAGE2_ON.has(layer.id)) || layer.defaultOn ? 'visible' : 'none' },
          ...(style.minzoom != null ? { minzoom: style.minzoom } : {}),
          ...(style.maxzoom != null ? { maxzoom: style.maxzoom } : {}),
          ...(stage2Layer
            ? { filter: style.filter ? ['all', style.filter, ['==', ['get', 'layer'], layer.id]] : ['==', ['get', 'layer'], layer.id] }
            : style.filter ? { filter: style.filter } : {}),
          ...(vectorSource && layer.sourceLayer ? { 'source-layer': layer.sourceLayer } : {}),
        }
        map.addLayer(spec as maplibregl.LayerSpecification)
      })
    }
    applyFilters()
    syncLayerVisibility()
    addLinkLayers()
    map.addSource('stage-huc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'stage-huc-fill',
      type: 'fill',
      source: 'stage-huc',
      paint: { 'fill-color': '#0369a1', 'fill-opacity': 0.12 },
    })
    map.addLayer({
      id: 'stage-huc-line',
      type: 'line',
      source: 'stage-huc',
      paint: { 'line-color': '#0369a1', 'line-width': 2 },
    })
    drawWaypoints()
    map.addSource('canal-names', { type: 'geojson', data: emptyCollection() })
    map.addLayer({
      id: 'canal-names',
      type: 'symbol',
      source: 'canal-names',
      minzoom: 13,
      layout: {
        visibility: 'none',
        'text-field': ['get', 'name'],
        'text-font': [PLSS_FONT],
        'text-size': 11,
        'text-offset': [0, 0.9],
        'text-anchor': 'top',
        'text-max-width': 10,
        'text-padding': 2,
        'text-optional': true,
      },
      paint: {
        'text-color': '#134e4a',
        'text-halo-color': '#ffffff',
        'text-halo-width': 1.4,
      },
    })
    mountStateBorders()
    ensureSmartFeedLayers()
    paintSmartFeedOverlay()
    raiseSmartFeedLayers()
    raisePointLayers()
    mountPolygonHoverLayers()
    wireSmartFeedMapDrawing()
    startWeatherRefresh()
    map.on('moveend', () => {
      writeHash()
      scheduleViewportScope()
      void refreshViewportLayers()
      if (smartFeedDialogOpen()) void refreshSmartFeedBoundaries()
    })
    schedulePersistedWater()
    map.on('idle', () => refreshLinkedPlaces())
    resolveMap()
    let hoverFrame = 0
    let hoverPoint: { x: number; y: number } | null = null
    let pointerInside = false
    map.on('mousemove', (event) => {
      pointerInside = true
      hoverPoint = event.point
      if (hoverFrame) return
      hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0
        const point = hoverPoint
        hoverPoint = null
        if (point && shouldRunHover({ moving: map.isMoving(), pointerInside })) applyHover(point)
        else hidePolygonHoverReadout()
      })
    })
    map.on('mouseout', () => {
      pointerInside = false
      hoverPoint = null
      if (hoveredPou) setPouFlag(hoveredPou, 'hover', false)
      hoveredPou = null
      if (hoveredLand) setLandFlag(hoveredLand, 'hover', false)
      hoveredLand = null
      clearAccessHover()
      clearPolygonHover()
      hideZonePopup()
      hideLandPopupSoon()
      map.getCanvas().style.cursor = dropPinArmed ? 'crosshair' : ''
    })
    map.on('dragstart', () => hidePolygonHoverReadout())
    map.on('touchstart', () => hidePolygonHoverReadout())
  })
  map.on('click', async (event) => {
    lastMapPoint = { lat: event.lngLat.lat, lng: event.lngLat.lng }
    if (Date.now() < suppressMapClickUntil) return
    if (dropPinArmed) {
      addWaypointAt(event.lngLat.lat, event.lngLat.lng)
      return
    }
    // Imported waypoints, tracks, and area shapes sit on top; open their card first.
    if (fieldImports?.handleClick(event.point)) {
      // Cancel any pending spot/details lookups so they do not append under the import card.
      panelToken += 1
      return
    }
    if (handleSmartFeedMapClick(event.lngLat.lng, event.lngLat.lat, event.point)) return
    const clicked = clickedSpotFeatures(event.point)
    if (map.getLayer('events-points')) {
      const notices = map.queryRenderedFeatures(event.point, { layers: ['events-points'] })
      const noticeId = notices[0]?.properties?.id
      const notice = noticeId ? activityNotices.find(item => item.id === String(noticeId)) : undefined
      if (notice) {
        openNotice(notice)
        return
      }
    }
    const hit = pickFeature(event.point)
    if (hit && isCountyCoverageLayer(hit.layer.id)) {
      openCountyCoverage((hit.properties || {}) as Record<string, unknown>, event.lngLat)
      return
    }
    if (!hit) {
      lastPouPickPoint = null
      const alertsHere = alertsAtPoint(event.point)
      if (alertsHere.length) {
        openWeatherAlerts(alertsHere, { lat: event.lngLat.lat, lng: event.lngLat.lng })
        return
      }
      if (managersShown()) {
        const opened = await identifyManager(event.lngLat.lng, event.lngLat.lat)
        if (opened) return
      }
      const fieldHit = await identifyFieldRaster(event.lngLat.lng, event.lngLat.lat)
      if (fieldHit) {
        const layer = registry.layers.find(item => item.id === fieldHit.layerId)
        if (layer) {
          if (clickTarget({ hitLayerId: layer.id, layerId: layer.id }) === 'spot') {
            if (!clicked.length) {
              clicked.push({
                layerId: layer.id,
                title: layer.title,
                sourceLayer: layer.sourceLayer,
                properties: { ...fieldHit.properties },
              })
            }
            void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)
            return
          }
          openDetails(layer, fieldHit.properties, { place: { lon: event.lngLat.lng, lat: event.lngLat.lat } })
          return
        }
      }
      // Bare ground: universal What's here.
      void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)
      return
    }
    const pickedLayer = paintOf.get(hit.layer.id)
    lastPouPickPoint = pickedLayer && isPouLayer(pickedLayer.id) ? event.point : null
    if (hit.layer.id === 'link-points') {
      const layer = waterLayer('pods')
      const anchor = geometryAnchor(hit.geometry)
      if (!layer || !anchor) return
      trackMapEvent('water_right_click', { layer: layer.id, meta: 'link-point' })
      openDetails(layer, {
        wr: hit.properties?.wr,
        o: hit.properties?.o || undefined,
        lon: anchor.lon,
        lat: anchor.lat,
      }, { geometry: hit.geometry })
      return
    }
    const layer = paintOf.get(hit.layer.id)
    if (!layer) {
      void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)
      return
    }
    if (clickTarget({ hitLayerId: hit.layer.id, layerId: layer.id }) === 'spot') {
      // Infrastructure lines, broadband blocks, and bare ground open What's here.
      void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)
      return
    }
    const clickEvent = classifyClickedLayer(layer)
    if (clickEvent) trackMapEvent(clickEvent, { layer: layer.id })
    if (layer.id === CURTAILMENT_LAYER_ID) await loadCurtailments()
    if (isOutlineLayer(layer.id)) {
      // Basin / district outlines cover the whole administrative unit. A click that
      // only hits that fill is bare ground: open What's here and leave the camera.
      void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)
      return
    }
    if (layer.id === HARDINESS_LAYER_ID) {
      openDetails(layer, hit.properties as Record<string, unknown>, {
        geometry: hit.geometry,
        id: hit.id,
        place: { lon: event.lngLat.lng, lat: event.lngLat.lat },
      })
      return
    }
    openDetails(layer, hit.properties as Record<string, unknown>, { geometry: hit.geometry, id: hit.id })
  })
  wireMapWaypointGestures()
}

async function loadIndex(prefix: string, basin: string): Promise<SearchHit[]> {
  const key = `${statePrefix()}:${prefix}${basin}`
  let pending = searchCache.get(key)
  if (!pending) {
    pending = fetch(dataFile('search', prefix, basin)).then(async (res) => {
      if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return []
      return await res.json() as SearchHit[]
    }).catch(() => [])
    searchCache.set(key, pending)
  }
  return pending
}

type SearchResult =
  | { kind: 'place'; name: string; lat: number; lon: number }
  | { kind: 'state'; id: string; name: string }
  | { kind: 'coord'; lat: number; lon: number }
  | { kind: 'address'; hit: AddressHit }
  | { kind: 'basin'; b: number; id?: string; name?: string }
  | { kind: 'record'; layerId: string; hit: SearchHit }

function searchHits(): HTMLButtonElement[] {
  return [...$('search-results').querySelectorAll<HTMLButtonElement>('.search-hit')]
}

function markSearchActive(index: number) {
  const hits = searchHits()
  searchActive = hits.length ? Math.max(0, Math.min(index, hits.length - 1)) : -1
  hits.forEach((button, i) => {
    const on = i === searchActive
    button.classList.toggle('active', on)
    button.setAttribute('aria-selected', on ? 'true' : 'false')
    if (on) button.scrollIntoView({ block: 'nearest' })
  })
}

let searchGen = 0
let geocodeAbort: AbortController | null = null
let addressMarker: maplibregl.Marker | null = null

function cancelGeocode() {
  geocodeAbort?.abort()
  geocodeAbort = null
}

function clearAddressMarker() {
  addressMarker?.remove()
  addressMarker = null
}

/** Drop the single temporary search pin. Tapping the pin removes it. */
function dropSearchPin(lat: number, lon: number, label: string) {
  clearAddressMarker()
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'address-pin'
  el.setAttribute('aria-label', 'Remove search pin: ' + label)
  el.title = label
  el.addEventListener('click', event => {
    event.stopPropagation()
    clearAddressMarker()
  })
  addressMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map)
}

function goToAddress(hit: AddressHit) {
  closeDetails()
  closeSearchResults()
  dropSearchPin(hit.lat, hit.lon, hit.label)
  map.flyTo({ center: [hit.lon, hit.lat], zoom: hit.zoom })
  if (hit.kind === 'address') void openSpotReport(hit.lat, hit.lon)
}

function closeSearchResults() {
  searchGen += 1
  cancelGeocode()
  const host = document.getElementById('search-results')
  const input = document.getElementById('q') as HTMLInputElement | null
  if (host) host.hidden = true
  input?.setAttribute('aria-expanded', 'false')
}

function goToCoord(lat: number, lon: number) {
  closeDetails()
  closeSearchResults()
  dropSearchPin(lat, lon, formatLatLon(lat, lon))
  map.flyTo({ center: [lon, lat], zoom: 15.5 })
  void openSpotReport(lat, lon)
}

function renderResults(items: SearchResult[], note: string) {
  const host = $('search-results')
  const input = $('q') as HTMLInputElement
  host.replaceChildren()
  searchActive = -1
  if (note) {
    const p = document.createElement('p')
    p.className = 'fine'
    p.textContent = note
    host.append(p)
  }
  items.slice(0, 20).forEach((item, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'search-hit'
    button.id = `search-hit-${index}`
    button.setAttribute('role', 'option')
    button.setAttribute('aria-selected', 'false')
    if (item.kind === 'place') {
      button.textContent = item.name
      button.addEventListener('click', () => {
        closeDetails()
        closeSearchResults()
        map.flyTo({ center: [item.lon, item.lat], zoom: 11 })
      })
    } else if (item.kind === 'state') {
      button.textContent = item.name
      button.addEventListener('click', () => {
        closeDetails()
        closeSearchResults()
        const state = stateById(catalog, item.id)
        if (state) flyToState(state)
      })
    } else if (item.kind === 'coord') {
      const tag = document.createElement('span')
      tag.className = 'search-kind'
      tag.textContent = 'Coordinates'
      button.append(tag, document.createTextNode(` ${formatLatLon(item.lat, item.lon)}`))
      button.addEventListener('click', () => goToCoord(item.lat, item.lon))
    } else if (item.kind === 'address') {
      const tag = document.createElement('span')
      tag.className = 'search-kind'
      tag.textContent = addressKindLabel(item.hit.kind)
      button.append(tag, document.createTextNode(' ' + item.hit.label))
      button.addEventListener('click', () => goToAddress(item.hit))
    } else if (item.kind === 'basin') {
      const division = item.id?.startsWith('d')
      const prefix = division ? 'Division' : (activeState?.areaLabel || 'Area')
      const num = division ? item.id?.slice(1) : item.b
      button.textContent = item.name ? `${prefix} ${num} — ${item.name}` : `${prefix} ${num}`
      button.addEventListener('click', () => {
        const select = $('area') as HTMLSelectElement
        select.value = item.id || String(item.b)
        applyFilters()
        fitBasin(item.b)
        writeHash()
        closeSearchResults()
      })
    } else {
      const layer = registry.layers.find(entry => entry.id === item.layerId)
      const who = layer?.names === 'hide' ? '' : (item.hit.o || '')
      const label = item.hit.wr || item.hit.id || 'Record'
      button.textContent = who ? `${label} — ${who}` : label
      button.addEventListener('click', () => {
        closeSearchResults()
        const clickEvent = classifyClickedLayer(layer)
        if (clickEvent) trackMapEvent(clickEvent, { layer: layer?.id, meta: 'search-hit' })
        map.flyTo({ center: [item.hit.lon, item.hit.lat], zoom: 13 })
        if (layer) openDetails(layer, { ...item.hit })
      })
    }
    host.append(button)
  })
  host.hidden = host.childElementCount === 0
  input.setAttribute('aria-expanded', host.hidden ? 'false' : 'true')
}

/** The trimmed text the dropdown last finished answering, so Enter knows whether to wait. */
let settledQuery = ''

async function runSearch(raw: string) {
  await runSearchInner(raw)
  if (raw.trim().length >= 2) settledQuery = raw.trim()
}

async function runSearchInner(raw: string) {
  const query = raw.trim()
  const gen = ++searchGen
  cancelGeocode()
  if (query.length < 2) {
    $('search-results').hidden = true
    ;($('q') as HTMLInputElement).setAttribute('aria-expanded', 'false')
    return
  }
  const coord = parseLatLon(query)
  if (coord) {
    renderResults([{ kind: 'coord', ...coord }], '')
    return
  }
  const parsed = parseWaterRight(query)
  const montana = !parsed ? areaKeyOfRight(query) : null
  if (parsed || (montana && /[A-Za-z]/.test(montana))) {
    const area = parsed ? parsed.basin : montana || ''
    const rows = await loadIndex('p', area)
    if (gen !== searchGen) return
    const needle = query.replace(/\s/g, '').toUpperCase()
    const hits = rows.filter(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
    const podsId = waterLayer('pods')?.id || 'id-pods'
    renderResults(hits.map(hit => ({ kind: 'record', layerId: podsId, hit })), hits.length ? '' : 'No matching water right in the extract.')
    return
  }
  if (looksLikeAddress(query)) {
    const quick: SearchResult[] = []
    const lower = query.toLowerCase()
    for (const place of PLACES) {
      if (place.name.toLowerCase().includes(lower)) quick.push({ kind: 'place', ...place })
    }
    renderResults(quick, 'Looking up address…')
    const abort = new AbortController()
    geocodeAbort = abort
    const center = map.getCenter()
    const { hits, failed } = await geocodeDetailed(query, { signal: abort.signal, near: { lat: center.lat, lon: center.lng }, kinds: ['address', 'street', 'place'] })
    if (gen !== searchGen || abort.signal.aborted) return
    renderResults(
      [...hits.map(hit => ({ kind: 'address', hit }) as SearchResult), ...quick],
      hits.length || quick.length ? '' : failed
        ? 'Address lookup is not responding. Check your connection and try again.'
        : 'No address match found. Try adding the town or state.',
    )
    return
  }
  const needle = query.toLowerCase()
  const items: SearchResult[] = []
  for (const state of catalog.states) {
    if (state.name.toLowerCase().includes(needle) || state.id.toLowerCase() === needle) {
      items.push({ kind: 'state', id: state.id, name: state.name })
    }
  }
  for (const place of PLACES) {
    if (place.name.toLowerCase().includes(needle)) items.push({ kind: 'place', ...place })
  }
  for (const row of basinRows) {
    const name = (row.name || '').toLowerCase()
    if (String(row.b) === query || (row.id && row.id.toLowerCase() === query.toLowerCase()) || name.includes(needle)) {
      items.push({ kind: 'basin', b: row.b ?? row.div ?? 0, id: row.id || (row.b == null ? undefined : String(row.b)), name: row.name })
    }
  }
  const basin = basinNumber()
  const areaCode = selectedArea()
  const indexKey = basin != null ? String(basin) : areaCode?.kind === 'code' ? areaCode.code : null
  // Places and areas first, then owner records, so the list appears quickly.
  if (gen !== searchGen) return
  renderResults(items, '')
  const podsId = waterLayer('pods')?.id || 'id-pods'
  const wellsId = waterLayer('wells')?.id || 'id-wells'
  let truncated = false
  if (indexKey) {
    const [pods, wells] = await Promise.all([
      loadIndex('p', indexKey),
      waterLayer('wells') ? loadIndex('w', indexKey) : Promise.resolve([] as SearchHit[]),
    ])
    const podHits = pods.filter(row => ownerMatches(row.o || '', query) || (row.wr || '').toLowerCase().includes(needle))
    if (podHits.length) {
      truncated = podHits.length > OWNER_SEARCH_CAP
      for (const hit of podHits.slice(0, OWNER_SEARCH_CAP)) items.push({ kind: 'record', layerId: podsId, hit })
    } else {
      const wellHits = wells.filter(row => ownerMatches(row.o || '', query) || (row.id || '').includes(query))
      truncated = wellHits.length > OWNER_SEARCH_CAP
      for (const hit of wellHits.slice(0, OWNER_SEARCH_CAP)) items.push({ kind: 'record', layerId: wellsId, hit })
    }
  } else {
    const loadShard = (path: string): Promise<OwnerSearchHit[]> => {
      let pending = ownerShardCache.get(path)
      if (!pending) {
        pending = fetch(path).then(async res => {
          if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return []
          return await res.json() as OwnerSearchHit[]
        }).catch(() => [])
        ownerShardCache.set(path, pending)
      }
      return pending
    }
    let found = await searchOwnersStatewide(statePrefix(), query, loadShard, 'p')
    let layerId = podsId
    if (!found.hits.length && waterLayer('wells')) {
      found = await searchOwnersStatewide(statePrefix(), query, loadShard, 'w')
      layerId = wellsId
    }
    truncated = found.truncated
    for (const hit of found.hits) items.push({ kind: 'record', layerId, hit })
  }
  const hasRecord = items.some(item => item.kind === 'record')
  const note = truncated
    ? 'Showing the first matches. Choose a basin to see every owner match in that basin.'
    : hasRecord || items.length
      ? ''
      : indexKey == null
        ? 'No matching record in this state.'
        : `No matching record in this ${(activeState?.areaLabel || 'area').toLowerCase()}.`
  if (gen !== searchGen) return
  renderResults(items, note)
  const localPlace = items.some(item => item.kind === 'place' || item.kind === 'state' || item.kind === 'basin')
  if (!localPlace && /[A-Za-z]{3}/.test(query) && query.length >= 3) {
    // No local place matched: look up towns, ZIP codes, counties and landmarks so "Kila" or
    // "Flathead County, MT" still lands somewhere. Records stay first; matches follow them.
    const abort = new AbortController()
    geocodeAbort = abort
    const center = map.getCenter()
    const { hits, failed } = await geocodeDetailed(query, { signal: abort.signal, limit: 4, near: { lat: center.lat, lon: center.lng }, kinds: ['place', 'landmark'] })
    if (gen !== searchGen || abort.signal.aborted) return
    if (hits.length) {
      renderResults([...items, ...hits.map(hit => ({ kind: 'address', hit }) as SearchResult)], '')
    } else if (!items.length && failed) {
      renderResults(items, 'Place lookup is not responding. Check your connection and try again.')
    }
  }
}

async function restoreSelection(sel: string) {
  const splitAt = sel.indexOf(':')
  if (splitAt < 0) return
  const layerId = sel.slice(0, splitAt)
  const key = sel.slice(splitAt + 1)
  const layer = registry.layers.find(item => item.id === layerId)
  if (!layer || !key) return
  if (layer.id.endsWith('-wells')) {
    const slash = key.indexOf('/')
    const basin = slash < 0 ? '0' : key.slice(0, slash)
    const id = slash < 0 ? key : key.slice(slash + 1)
    const rows = await loadIndex('w', basin)
    const hit = rows.find(row => row.id === id)
    if (hit) openDetails(layer, { ...hit })
    return
  }
  if (statePrefix() === 'id') {
    const parsed = parseWaterRight(key)
    if (!parsed) return
    const rows = await loadIndex('p', parsed.basin)
    const needle = key.replace(/\s/g, '').toUpperCase()
    const hit = rows.find(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
    if (hit) openDetails(layer, { ...hit })
    return
  }
  const area = basinNumber()
  if (area == null) return
  const rows = await loadIndex('p', String(area))
  const needle = key.replace(/\s/g, '').toUpperCase()
  const hit = rows.find(row => (row.wr || '').replace(/\s/g, '').toUpperCase() === needle)
  if (hit) openDetails(layer, { ...hit })
}

function waitForMapIdle(): Promise<void> {
  if (!map) return Promise.resolve()
  return new Promise(resolve => {
    const timer = setTimeout(resolve, 8000)
    map.once('idle', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

function applySharedLayers(layerIds: readonly string[]) {
  const visibleIds: string[] = []
  for (const layer of registry.layers) {
    const visible = shareLayerOn(layer, layerIds, registry.layers, Boolean(layer.defaultOn))
    if (visible) visibleIds.push(layer.id)
    setVisibilityChecked(layer.id, visible)
    for (const [paintId, owner] of paintOf) {
      if (owner.id !== layer.id || !map.getLayer(paintId)) continue
      map.setLayoutProperty(paintId, 'visibility', visible && layerShownInViewport(layer) ? 'visible' : 'none')
    }
  }
  layerCatalog = catalogFromVisibleLayers(visibleIds)
  syncCatalogButtons()
}

async function applyShare(state: ShareState) {
  suppressHash = true
  try {
    if (state.base) setBasemap(state.base)
    const requested = state.state ? stateById(catalog, state.state) : undefined
    const cameraWins = state.lat != null && state.lng != null
    if (requested && requested.id !== activeState?.id && !cameraWins) {
      activeState = requested
      await loadAreas()
      renderToggles()
    }
    if (requested && !cameraWins && !state.spot) {
      flyToState(requested, 0)
    }
    if (state.layers) {
      applySharedLayers(state.layers)
      restoreOverlaySliders(state)
      syncLayerVisibility()
      syncGroupMasters()
    } else {
      restoreOverlaySliders(state)
      syncOverlayOpacity()
    }
    setManagerOverlay(state.base === 'managers' || overlayFromShare(state.base, state.layers))
    if (state.basin) {
      const select = $('area') as HTMLSelectElement
      if ([...select.options].some(option => option.value === state.basin)) select.value = state.basin
      applyFilters()
    }
    if (state.lat != null && state.lng != null) {
      map.jumpTo({ center: [state.lng, state.lat], zoom: state.z ?? 6 })
    } else if (!state.spot) {
      fitBasin(basinNumber())
    }
    if (state.spot) {
      const camera = spotCamera(state.spot, state.z ?? map.getZoom())
      if (camera) {
        const center = map.getCenter()
        const zoom = camera.zoom ?? map.getZoom()
        const same = Math.abs(center.lat - camera.lat) < 1e-5
          && Math.abs(center.lng - camera.lng) < 1e-5
          && Math.abs(map.getZoom() - zoom) < 0.01
        if (!same) map.jumpTo({ center: [camera.lng, camera.lat], zoom })
        if (!same || !map.areTilesLoaded() || map.isMoving()) await waitForMapIdle()
        await openSpotReport(camera.lat, camera.lng)
      }
    } else if (state.sel) await restoreSelection(state.sel)
  } finally {
    syncStateBorders()
    syncCountyCoverage()
    syncPresetButtons()
    syncCutoffControl()
    applyJuniorHighlight()
    suppressHash = false
    writeHash()
  }
}

let accountingDistricts: AcctDistrict[] | null = null
let wd34Geometry: { type?: string; coordinates?: unknown } | null | undefined
let panelToken = 0

function fillDistrictBody(out: HTMLElement, dist: AcctDistrict) {
  const who = document.createElement('p')
  who.textContent = `Water District ${dist.id} — ${dist.name}`
  out.append(who)
  const page = document.createElement('a')
  page.href = dist.page
  page.target = '_blank'
  page.rel = 'noopener noreferrer'
  page.textContent = 'District accounting page'
  out.append(page)
  if (dist.workbook?.latest) {
    const p = document.createElement('p')
    const latest = dist.workbook.latest
    p.textContent =
      `Storage workbook ${dist.workbook.season.start} to ${dist.workbook.season.end}. ` +
      `Latest published day ${latest.date || '—'}: decree date ${latest.decreeDate || '—'}, ` +
      `percent filled ${latest.percentFilled ?? '—'}, inflow ${latest.inflowCfs ?? '—'} cubic feet per second. ` +
      dist.workbook.note
    out.append(p)
  } else {
    const p = document.createElement('p')
    p.textContent = 'No storage workbook was reachable for this district.'
    out.append(p)
  }
  const files = document.createElement('ul')
  for (const file of dist.files) {
    const li = document.createElement('li')
    if (file.available) {
      const a = document.createElement('a')
      a.href = file.url
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = file.title
      li.append(a)
    } else {
      li.textContent = `${file.title} (HTTP ${file.status ?? '—'})`
    }
    files.append(li)
  }
  out.append(files)
  const hist = document.createElement('p')
  hist.textContent = `Measured history, irrigation year ${dist.history.year}: ${dist.history.sites} sites. ${dist.history.note}`
  out.append(hist)
  void fetch(dist.history.path).then(async (res) => {
    if (!res.ok || !out.isConnected) return
    const data = await res.json() as { sites?: Record<string, { name: string; days: Array<[string, number | null]> }> }
    const sites = Object.entries(data.sites || {}).slice(0, 8)
    if (!sites.length || !out.isConnected) return
    const list = document.createElement('ul')
    for (const [id, site] of sites) {
      const last = site.days[site.days.length - 1]
      const li = document.createElement('li')
      li.textContent = last
        ? `${site.name} (${id}): ${last[1] ?? '—'} cubic feet per second on ${last[0]}`
        : `${site.name} (${id})`
      list.append(li)
    }
    out.append(list)
  })
}

async function loadAccountingDistricts(): Promise<AcctDistrict[]> {
  if (accountingDistricts) return accountingDistricts
  try {
    const res = await fetch('/data/accounting/index.json')
    if (!res.ok) {
      accountingDistricts = []
      return []
    }
    const data = await res.json() as { districts?: AcctDistrict[] }
    accountingDistricts = data.districts || []
  } catch {
    accountingDistricts = []
  }
  return accountingDistricts
}

async function loadWd34Geometry(): Promise<{ type?: string; coordinates?: unknown } | null> {
  if (wd34Geometry !== undefined) return wd34Geometry
  try {
    const res = await fetch('/data/id-basins.geojson')
    if (!res.ok) {
      wd34Geometry = null
      return null
    }
    const data = await res.json() as { features?: Array<{ properties?: { b?: unknown }; geometry?: { type?: string; coordinates?: unknown } }> }
    const feature = (data.features || []).find(item => Number(item.properties?.b) === 34)
    wd34Geometry = feature?.geometry || null
  } catch {
    wd34Geometry = null
  }
  return wd34Geometry
}

async function appendPublishedAccounting(
  host: HTMLElement,
  token: number,
  input: { lon: number; lat: number } | null,
  props: Record<string, unknown>,
) {
  const geometry = input ? await loadWd34Geometry() : null
  if (token !== panelToken || !host.isConnected) return
  const inside = !!(input && polygonContains(input.lon, input.lat, geometry))
  if (!showsWd34Accounting({ insideWd34: inside, basin: props.b, wr: props.wr || props.wrs })) return
  const details = document.createElement('details')
  const summary = document.createElement('summary')
  summary.textContent = 'Published accounting'
  const body = document.createElement('div')
  body.className = 'fine'
  details.append(summary, body)
  host.append(details)
  const districts = await loadAccountingDistricts()
  if (token !== panelToken || !body.isConnected) return
  const dist = districts.find(item => item.id === '34')
  if (!dist) {
    body.textContent = 'Accounting extract is not available.'
    return
  }
  fillDistrictBody(body, dist)
}

function focusLonLat(
  props: Record<string, unknown>,
  focus: { geometry?: maplibregl.GeoJSONFeature['geometry'] | null; place?: { lon: number; lat: number } | null } = {},
): { lon: number; lat: number } | null {
  if (focus.place && Number.isFinite(focus.place.lon) && Number.isFinite(focus.place.lat)) return focus.place
  const anchor = focus.geometry ? geometryAnchor(focus.geometry) : null
  if (anchor) return anchor
  const lon = Number(props.lon)
  const lat = Number(props.lat)
  if (Number.isFinite(lon) && Number.isFinite(lat)) return { lon, lat }
  if (lastMapPoint) return { lon: lastMapPoint.lng, lat: lastMapPoint.lat }
  return null
}

function appendGaugeDetails(host: HTMLElement, props: Record<string, unknown>, token: number) {
  const site = String(props.site || props.id || '').trim()
  const name = String(props.name || '').trim()
  if (name) {
    const line = document.createElement('p')
    const label = document.createElement('strong')
    label.textContent = 'Name: '
    line.append(label, document.createTextNode(name))
    host.append(line)
  }
  if (site) {
    const line = document.createElement('p')
    const label = document.createElement('strong')
    label.textContent = 'Site number: '
    line.append(label, document.createTextNode(site))
    host.append(line)
  }
  const out = document.createElement('div')
  host.append(out)
  void loadGaugeReadout(out, site, token)
}

async function loadGaugeReadout(out: HTMLElement, site: string, token: number) {
  const layer = registry.layers.find(item => item.id === GAUGE_LAYER_ID)
  if (!/^\d{7,}$/.test(site)) {
    out.textContent = 'No site number on this gauge.'
    return
  }
  try {
    const year = new Date().getFullYear()
    const [latest, days] = await Promise.all([
      fetchInstantaneousCfs(site).catch(() => null),
      fetchDailyYear(site, year).catch(() => []),
    ])
    if (token !== panelToken || !out.isConnected) return
    out.replaceChildren()
    const p = document.createElement('p')
    if (latest) {
      p.textContent = `Latest flow: ${latest.cfs} cubic feet per second at ${latest.dateTime}${latest.qualifiers ? ` (${latest.qualifiers})` : ''}.`
    } else {
      p.textContent = 'No recent flow reading.'
    }
    out.append(p)
    const recent = [...days].sort((a, b) => a.date.localeCompare(b.date)).slice(-5)
    if (recent.length) {
      const list = document.createElement('ul')
      for (const day of recent) {
        const li = document.createElement('li')
        li.textContent = `${day.date}: ${day.cfs} cubic feet per second`
        list.append(li)
      }
      out.append(list)
    } else {
      const empty = document.createElement('p')
      empty.textContent = 'No daily flow readings for this year.'
      out.append(empty)
    }
    if (layer) {
      const href = officialRecordUrl(layer.officialRecord, { id: site })
      if (href) {
        const link = document.createElement('a')
        link.href = href
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = 'Official record'
        out.append(link)
      }
    }
  } catch (error) {
    if (token !== panelToken || !out.isConnected) return
    out.textContent = error instanceof Error ? error.message : 'The stream gauge reading could not be loaded.'
  }
}

function supportAddressOk(label: string, address: string): boolean {
  if (label === 'EVM') return /^0x[a-fA-F0-9]{40}$/.test(address)
  if (label === 'Solana') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
  if (label === 'Bitcoin') return /^bc1[ac-hj-np-z02-9]{25,87}$/.test(address)
  return false
}

async function loadSupport() {
  const host = $('support-body')
  try {
    const res = await fetch('/data/support.json')
    if (!res.ok) throw new Error('missing')
    const data = await res.json() as { addresses?: Array<{ label?: string; note?: string; address?: string }> }
    const rows = (data.addresses || []).filter(row => row.label && row.address && supportAddressOk(row.label, row.address))
    if (!rows.length) throw new Error('missing')
    host.replaceChildren()
    for (const row of rows) {
      const block = document.createElement('section')
      block.className = 'support-row'
      const title = document.createElement('h2')
      title.textContent = row.label || ''
      block.append(title)
      if (row.note) {
        const note = document.createElement('p')
        note.className = 'support-note'
        note.textContent = row.note
        block.append(note)
      }
      const code = document.createElement('code')
      code.textContent = row.address || ''
      const copyWrap = document.createElement('span')
      copyWrap.className = 'copy'
      const copy = document.createElement('button')
      copy.type = 'button'
      copy.className = 'header-btn'
      copy.textContent = 'Copy address'
      const tip = document.createElement('span')
      tip.className = 'tip'
      tip.setAttribute('role', 'status')
      const address = row.address || ''
      copy.addEventListener('click', () => { void copyText(copy, address) })
      copyWrap.append(copy, tip)
      block.append(code, copyWrap)
      host.append(block)
    }
    const warning = document.createElement('p')
    warning.className = 'support-warning'
    warning.textContent = 'Send each coin only on its listed network.'
    host.append(warning)
  } catch {
    host.textContent = 'Payment address is not configured.'
  }
}

async function loadChanges() {
  try {
    const res = await fetch('/data/changes/recent.json')
    if (!res.ok) return
    changesCatalog = parseChangeCatalog(await res.json())
  } catch {
    changesCatalog = null
  }
}

function watchMode(): 'radius' | 'polygon' | 'boundary' {
  const picked = document.querySelector<HTMLInputElement>('input[name="watch-mode"]:checked')
  if (picked?.value === 'polygon') return 'polygon'
  if (picked?.value === 'boundary') return 'boundary'
  return 'radius'
}

function smartFeedDialogOpen(): boolean {
  return !!(document.getElementById('area-watch') as HTMLDialogElement | null)?.open
}

function watchMiles(): SmartFeedRadius {
  const picked = document.querySelector<HTMLInputElement>('input[name="watch-miles"]:checked')
  const miles = Number(picked?.value || 15)
  return miles === 5 || miles === 25 || miles === 50 ? miles : 15
}

function selectedTopics(): SmartFeedTopicId[] {
  return [...document.querySelectorAll<HTMLInputElement>('#smart-feed-topics input[data-topic]')]
    .filter(input => input.checked)
    .map(input => input.dataset.topic as SmartFeedTopicId)
}

function persistSmartFeeds() {
  try { localStorage.setItem(SMART_FEEDS_KEY, saveSmartFeeds(smartFeedStore)) } catch { /* private mode */ }
}

/** A drawn border with 3+ corners counts even before Apply: Save area, Apply, and exports all use it. */
function commitDraftPolygon(): boolean {
  if (watchMode() !== 'polygon' || smartFeedDraw.length < 3) return false
  if (smartFeedDrawing) {
    smartFeedDrawing = false
    smartFeedStroke = []
    smartFeedStrokeActive = false
  }
  return true
}

function setSmartFeedSaveNote(message: string) {
  const note = document.getElementById('smart-feed-save-note')
  if (!note) return
  note.textContent = message
  note.hidden = !message
}

function draftGeometry(): WatchGeometry | null {
  if (watchMode() === 'polygon') {
    if (smartFeedDrawing || smartFeedDraw.length < 3) return null
    return { kind: 'polygon', ring: closeRing(smartFeedDraw as SmartFeedLngLat[]) }
  }
  if (watchMode() === 'boundary') return smartFeedBoundary
  if (!smartFeedPin) return null
  return { kind: 'radius', lat: smartFeedPin.lat, lng: smartFeedPin.lng, miles: watchMiles() }
}

function draftAreaRecord(geometry: WatchGeometry, topics: SmartFeedTopicId[]): SmartFeedArea {
  const name = (($('smart-feed-name') as HTMLInputElement).value || '').trim() || 'Watch area'
  return {
    id: smartFeedEditingId || smartFeedDraft?.id || newAreaId(),
    name,
    geometry,
    topics,
    createdAt: smartFeedDraft?.createdAt || new Date().toISOString().slice(0, 10),
    lastCheckAt: smartFeedDraft?.lastCheckAt || '',
    lastItemIds: smartFeedDraft?.lastItemIds || [],
  }
}

function currentDraftArea(): SmartFeedArea | null {
  const geometry = draftGeometry()
  const topics = selectedTopics()
  if (!smartFeedReady(geometry, topics) || !geometry) return null
  return draftAreaRecord(geometry, topics)
}

function draftOverlayArea(): SmartFeedArea | null {
  const geometry = draftGeometry()
  if (!geometry) return null
  return draftAreaRecord(geometry, selectedTopics())
}

function overlayRole(id: string, selected: boolean): 'saved' | 'selected' | 'draft' {
  if (selected) return 'selected'
  if (id === 'draft') return 'draft'
  return 'saved'
}

function paintSmartFeedOverlay() {
  if (!map) return
  const open = smartFeedDialogOpen()
  const features: GeoJSON.Feature[] = []
  for (const area of smartFeedStore.areas) {
    if (open && smartFeedPolygonCleared && area.id === smartFeedEditingId && area.geometry.kind === 'polygon') continue
    const feature = geometryToFeature(area)
    feature.properties = {
      ...(feature.properties || {}),
      role: overlayRole(area.id, area.id === smartFeedSelectedId || area.id === smartFeedEditingId),
    }
    features.push(feature)
  }
  if (open) {
    const draft = draftOverlayArea()
    const editing = smartFeedStore.areas.find(area => area.id === smartFeedEditingId)
    const draftChanged = !editing || JSON.stringify(editing.geometry) !== JSON.stringify(draft?.geometry)
    if (draft && draftChanged) {
      const feature = geometryToFeature({ ...draft, id: 'draft' })
      feature.properties = { ...(feature.properties || {}), role: 'draft' }
      features.push(feature)
    } else if (!draft && watchMode() === 'radius' && smartFeedPin) {
      features.push({
        type: 'Feature',
        properties: { id: 'draft', role: 'draft', kind: 'radius' },
        geometry: watchGeometryGeoJson({
          kind: 'radius',
          lat: smartFeedPin.lat,
          lng: smartFeedPin.lng,
          miles: watchMiles(),
        }),
      })
    }
    const live = smartFeedStrokeActive ? smartFeedStroke : (smartFeedDrawing ? smartFeedDraw : [])
    if (live.length) {
      features.push({
        type: 'Feature',
        properties: { role: 'draw' },
        geometry: { type: 'LineString', coordinates: live },
      })
      if (live.length >= 3) {
        features.push({
          type: 'Feature',
          properties: { role: 'draft' },
          geometry: { type: 'Polygon', coordinates: [closeRing(live as SmartFeedLngLat[])] },
        })
      }
    }
  }
  const data = { type: 'FeatureCollection' as const, features }
  const source = map.getSource('smart-feeds') as maplibregl.GeoJSONSource | undefined
  if (source) source.setData(data)
  const picks = map.getSource('smart-feed-picks') as maplibregl.GeoJSONSource | undefined
  if (picks) {
    const showPicks = open && watchMode() === 'boundary'
    picks.setData(showPicks
      ? boundaryFeatureCollection(visibleBoundaryChoices(), smartFeedBoundaryHover)
      : { type: 'FeatureCollection', features: [] })
  }
  raiseSmartFeedLayers()
}

function ensureSmartFeedLayers() {
  if (!map) return
  if (!map.getSource('smart-feeds')) {
    map.addSource('smart-feeds', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'smart-feeds-fill',
      type: 'fill',
      source: 'smart-feeds',
      filter: ['any', ['==', ['geometry-type'], 'Polygon'], ['==', ['geometry-type'], 'MultiPolygon']],
      paint: {
        'fill-color': ['case', ['==', ['get', 'role'], 'saved'], SMART_FEED_FILL, SMART_FEED_FILL_ACTIVE],
        'fill-opacity': ['case', ['==', ['get', 'role'], 'saved'], 0.1, ['==', ['get', 'role'], 'selected'], 0.2, 0.26],
      },
    })
    map.addLayer({
      id: 'smart-feeds-casing',
      type: 'line',
      source: 'smart-feeds',
      paint: {
        'line-color': SMART_FEED_CASING,
        'line-width': ['case', ['==', ['get', 'role'], 'saved'], 3.5, 5],
        'line-opacity': 0.9,
      },
    })
    map.addLayer({
      id: 'smart-feeds-line',
      type: 'line',
      source: 'smart-feeds',
      paint: {
        'line-color': ['case', ['==', ['get', 'role'], 'saved'], SMART_FEED_LINE, SMART_FEED_LINE_ACTIVE],
        'line-width': ['case', ['==', ['get', 'role'], 'saved'], 1.6, ['==', ['get', 'role'], 'selected'], 2.8, 2.6],
      },
    })
  }
  if (!map.getSource('smart-feed-picks')) {
    map.addSource('smart-feed-picks', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    map.addLayer({
      id: 'smart-feed-picks-fill',
      type: 'fill',
      source: 'smart-feed-picks',
      paint: {
        'fill-color': SMART_FEED_FILL,
        'fill-opacity': ['case', ['boolean', ['get', 'hover'], false], 0.2, 0.05],
      },
    })
    map.addLayer({
      id: 'smart-feed-picks-line',
      type: 'line',
      source: 'smart-feed-picks',
      paint: {
        'line-color': ['case', ['boolean', ['get', 'hover'], false], SMART_FEED_LINE_ACTIVE, SMART_FEED_LINE],
        'line-width': ['case', ['boolean', ['get', 'hover'], false], 2.4, 1.2],
        'line-opacity': 0.9,
      },
    })
  }
  raiseSmartFeedLayers()
}

function raiseSmartFeedLayers() {
  if (!map) return
  for (const id of [
    'smart-feed-picks-fill',
    'smart-feed-picks-line',
    'smart-feeds-fill',
    'smart-feeds-casing',
    'smart-feeds-line',
  ]) {
    if (map.getLayer(id)) map.moveLayer(id)
  }
}

function visibleBoundaryChoices(): BoundaryChoice[] {
  if (!smartFeedBoundaryUnit) return smartFeedBoundaryChoices
  return smartFeedBoundaryChoices.filter(choice => choice.unit === smartFeedBoundaryUnit)
}

function syncSmartFeedPinMarker() {
  if (!map) return
  const show = smartFeedDialogOpen() && watchMode() === 'radius' && smartFeedPin
  if (!show) {
    smartFeedPinMarker?.remove()
    smartFeedPinMarker = null
    return
  }
  if (!smartFeedPinMarker) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'smart-feed-pin'
    el.setAttribute('aria-label', 'Watch pin')
    el.innerHTML = smartFeedPinSvg()
    smartFeedPinMarker = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: true })
    smartFeedPinMarker.on('drag', () => {
      const lngLat = smartFeedPinMarker?.getLngLat()
      if (!lngLat) return
      smartFeedPin = { lat: lngLat.lat, lng: lngLat.lng }
      paintSmartFeedOverlay()
      const point = $('watch-point')
      if (point) point.textContent = `Pin ${lngLat.lat.toFixed(5)}, ${lngLat.lng.toFixed(5)}. Drag the pin or click the map to move it.`
    })
    smartFeedPinMarker.on('dragend', () => {
      refreshSmartFeedDraft()
      if (smartFeedPin) fitSmartFeedGeometry({ kind: 'radius', lat: smartFeedPin.lat, lng: smartFeedPin.lng, miles: watchMiles() })
    })
    smartFeedPinMarker.setLngLat([smartFeedPin!.lng, smartFeedPin!.lat]).addTo(map)
    return
  }
  smartFeedPinMarker.setLngLat([smartFeedPin!.lng, smartFeedPin!.lat])
}

function smartFeedHintText(): string {
  if (!smartFeedDialogOpen()) return ''
  if (watchMode() === 'radius' && !smartFeedPin) return 'Click map to place pin'
  if (watchMode() === 'polygon' && smartFeedDrawing) {
    return smartFeedDrawTool === 'points' ? 'Click map to add corners' : 'Drag to draw a border'
  }
  if (watchMode() === 'boundary' && !smartFeedBoundary) return 'Click a highlighted boundary'
  return ''
}

function syncSmartFeedMapChrome() {
  const hint = document.getElementById('smart-feed-hint')
  const toolbar = document.getElementById('smart-feed-toolbar')
  const readout = document.getElementById('smart-feed-area-readout')
  const open = smartFeedDialogOpen()
  document.body.classList.toggle('smart-feed-open', open)
  document.body.classList.toggle('smart-feed-drawing', open && watchMode() === 'polygon' && smartFeedDrawing)
  if (hint) {
    const text = smartFeedHintText()
    hint.hidden = !text
    hint.textContent = text
  }
  if (toolbar) {
    toolbar.hidden = !(open && watchMode() === 'polygon' && (smartFeedDrawing || (smartFeedDraw.length >= 3 && !smartFeedEditingId)))
  }
  const drawBtn = document.getElementById('smart-feed-tool-draw')
  const pointsBtn = document.getElementById('smart-feed-tool-points')
  drawBtn?.setAttribute('aria-pressed', smartFeedDrawTool === 'freehand' ? 'true' : 'false')
  pointsBtn?.setAttribute('aria-pressed', smartFeedDrawTool === 'points' ? 'true' : 'false')
  if (readout) {
    const geometry = draftGeometry() || (smartFeedDraw.length >= 3 ? { kind: 'polygon' as const, ring: closeRing(smartFeedDraw as SmartFeedLngLat[]) } : null)
    readout.textContent = watchAreaLabel(geometry)
  }
  if (map) map.getCanvas().style.cursor = smartFeedHintText() ? 'crosshair' : ''
}

function fitSmartFeedGeometry(geometry: WatchGeometry) {
  if (!map) return
  const bounds = watchBounds(geometry)
  if (![bounds.west, bounds.south, bounds.east, bounds.north].every(Number.isFinite)) return
  const narrow = window.matchMedia('(max-width: 768px)').matches
  map.fitBounds([[bounds.west, bounds.south], [bounds.east, bounds.north]], {
    padding: narrow
      ? { top: 56, bottom: Math.round(window.innerHeight * 0.52), left: 28, right: 28 }
      : { top: 48, bottom: 56, left: 56, right: 400 },
    duration: 650,
    maxZoom: 12,
  })
}

function stopSmartFeedStroke() {
  smartFeedStrokeActive = false
  smartFeedStroke = []
  if (map) {
    map.dragPan.enable()
    map.touchZoomRotate.enable()
  }
}

function projectLngLat(point: SmartFeedLngLat): { x: number; y: number } {
  const projected = map.project(point)
  return { x: projected.x, y: projected.y }
}

function applyDrawnRing(points: SmartFeedLngLat[]) {
  const simplified = simplifyLngLat(points, projectLngLat, 2.6)
  const open = openRing(simplified)
  if (open.length < 3) return
  smartFeedDraw = open
  smartFeedDrawing = false
  refreshSmartFeedDraft()
}

function startSmartFeedDrawing() {
  smartFeedPolygonCleared = false
  smartFeedDrawing = true
  smartFeedDraw = []
  smartFeedStroke = []
  refreshSmartFeedDraft()
}

async function loadBoundaryChoices(sources: BoundarySource[]): Promise<BoundaryChoice[]> {
  const rows: BoundaryChoice[] = []
  for (const source of sources) {
    const cached = smartFeedBoundaryCache.get(`${source.state}:${source.unit}`)
    if (cached) {
      rows.push(...cached)
      continue
    }
    try {
      const res = await fetch(source.path)
      if (!res.ok) continue
      const parsed = parseBoundaryChoices(await res.json(), source)
      smartFeedBoundaryCache.set(`${source.state}:${source.unit}`, parsed)
      rows.push(...parsed)
    } catch {
      /* published file did not answer */
    }
  }
  return rows
}

function renderBoundaryControls() {
  const mode = document.getElementById('watch-mode-boundary')
  const label = document.getElementById('watch-mode-boundary-label')
  const units = document.getElementById('smart-feed-boundary-units')
  const select = document.getElementById('smart-feed-boundary-select') as HTMLSelectElement | null
  const search = document.getElementById('smart-feed-boundary-search') as HTMLInputElement | null
  const sources = smartFeedBoundarySources
  const keepBoundary = !!smartFeedBoundary
  if (mode) mode.hidden = !sources.length && !keepBoundary
  if (label) label.textContent = sources.length ? boundaryModeLabel(sources) : 'Pick boundary'
  if (!sources.length && !keepBoundary && watchMode() === 'boundary') {
    const radius = document.querySelector<HTMLInputElement>('input[name="watch-mode"][value="radius"]')
    if (radius) radius.checked = true
  }
  const unitLabels = [...new Map(sources.map(source => [source.unit, source.label])).entries()]
  if (units) {
    units.replaceChildren()
    units.hidden = unitLabels.length < 2
    for (const [unit, text] of unitLabels) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'header-btn'
      button.textContent = text
      button.setAttribute('aria-pressed', smartFeedBoundaryUnit === unit ? 'true' : 'false')
      button.addEventListener('click', () => {
        smartFeedBoundaryUnit = unit
        renderBoundaryControls()
        paintSmartFeedOverlay()
      })
      units.append(button)
    }
  }
  if (!smartFeedBoundaryUnit && unitLabels[0]) smartFeedBoundaryUnit = unitLabels[0][0]
  if (select) {
    const query = search?.value || ''
    const choices = filterBoundaryChoices(visibleBoundaryChoices(), query)
    const current = smartFeedBoundary?.id && smartFeedBoundary.unit === smartFeedBoundaryUnit
      ? `${smartFeedBoundary.state}:${smartFeedBoundary.unit}:${smartFeedBoundary.id}`
      : ''
    select.replaceChildren()
    const blank = document.createElement('option')
    blank.value = ''
    blank.textContent = choices.length ? 'Choose a boundary' : 'No published boundaries in this view'
    select.append(blank)
    for (const choice of choices) {
      const option = document.createElement('option')
      option.value = choice.key
      option.textContent = choice.label
      select.append(option)
    }
    select.value = choices.some(choice => choice.key === current) ? current : ''
  }
}

async function refreshSmartFeedBoundaries() {
  const token = ++smartFeedBoundaryLoad
  const states = currentViewportStates()
  const sources = boundarySourcesForStates(states.length ? states : (activeState?.id ? [activeState.id] : []))
  smartFeedBoundarySources = sources
  if (!sources.length) {
    smartFeedBoundaryChoices = []
    renderBoundaryControls()
    paintSmartFeedOverlay()
    return
  }
  const choices = await loadBoundaryChoices(sources)
  if (token !== smartFeedBoundaryLoad) return
  smartFeedBoundaryChoices = choices
  if (smartFeedBoundaryUnit && !sources.some(source => source.unit === smartFeedBoundaryUnit)) {
    smartFeedBoundaryUnit = sources[0]?.unit || ''
  }
  renderBoundaryControls()
  paintSmartFeedOverlay()
}

function applyBoundaryChoice(choice: BoundaryChoice, fit = true) {
  smartFeedBoundary = {
    kind: 'boundary',
    state: choice.state,
    unit: choice.unit,
    id: choice.id,
    name: choice.name,
    geometry: choice.geometry,
  }
  smartFeedBoundaryUnit = choice.unit
  const name = document.getElementById('smart-feed-name') as HTMLInputElement | null
  if (name && !name.value.trim()) name.value = choice.name.slice(0, 80)
  renderBoundaryControls()
  refreshSmartFeedDraft()
  if (fit) fitSmartFeedGeometry(smartFeedBoundary)
}

let smartFeedDrawWired = false
function wireSmartFeedMapDrawing() {
  if (!map || smartFeedDrawWired) return
  smartFeedDrawWired = true
  const canvas = map.getCanvas()
  const pointFromEvent = (event: PointerEvent): SmartFeedLngLat | null => {
    const rect = canvas.getBoundingClientRect()
    const lngLat = map.unproject([event.clientX - rect.left, event.clientY - rect.top])
    return [lngLat.lng, lngLat.lat]
  }
  canvas.addEventListener('pointerdown', event => {
    if (!smartFeedDialogOpen() || watchMode() !== 'polygon' || !smartFeedDrawing) return
    if (event.button !== 0) return
    const point = pointFromEvent(event)
    if (!point) return
    smartFeedStrokeActive = true
    smartFeedStroke = [point]
    map.dragPan.disable()
    canvas.setPointerCapture(event.pointerId)
    paintSmartFeedOverlay()
  })
  canvas.addEventListener('pointermove', event => {
    if (smartFeedStrokeActive) {
      const point = pointFromEvent(event)
      if (!point) return
      const last = smartFeedStroke[smartFeedStroke.length - 1]
      if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < 1e-7) return
      if (smartFeedStroke.length < MAX_STROKE_POINTS) smartFeedStroke.push(point)
      paintSmartFeedOverlay()
      return
    }
    if (!smartFeedDialogOpen() || watchMode() !== 'boundary') return
    const point = pointFromEvent(event)
    if (!point) return
    const hit = boundaryAtPoint(visibleBoundaryChoices(), point[0], point[1])
    const key = hit?.key || ''
    if (key === smartFeedBoundaryHover) return
    smartFeedBoundaryHover = key
    paintSmartFeedOverlay()
  })
  const finishStroke = (event: PointerEvent) => {
    if (!smartFeedStrokeActive) return
    const point = pointFromEvent(event)
    if (point) smartFeedStroke.push(point)
    const stroke = smartFeedStroke.slice()
    stopSmartFeedStroke()
    try { canvas.releasePointerCapture(event.pointerId) } catch { /* already released */ }
    if (stroke.length < 2) {
      paintSmartFeedOverlay()
      return
    }
    const length = strokePixelLength(stroke, projectLngLat)
    if (smartFeedDrawTool === 'points' || length < 12) {
      smartFeedDraw.push(stroke[0])
      paintSmartFeedOverlay()
      syncSmartFeedMapChrome()
      const note = document.getElementById('watch-polygon-note')
      if (note) note.textContent = `${smartFeedDraw.length} corners. Click Apply when the border is closed.`
      return
    }
    applyDrawnRing(stroke)
  }
  canvas.addEventListener('pointerup', finishStroke)
  canvas.addEventListener('pointercancel', () => {
    stopSmartFeedStroke()
    paintSmartFeedOverlay()
  })
}

function renderSavedFeeds() {
  const host = $('smart-feed-saved')
  host.replaceChildren()
  if (!smartFeedStore.areas.length) {
    const empty = document.createElement('p')
    empty.className = 'fine'
    empty.textContent = 'No saved areas yet. Define an area, name it, then Save area.'
    host.append(empty)
    return
  }
  const list = document.createElement('ul')
  list.className = 'smart-feed-list'
  for (const area of smartFeedStore.areas) {
    const item = document.createElement('li')
    item.classList.toggle('is-selected', area.id === smartFeedSelectedId || area.id === smartFeedEditingId)
    const title = document.createElement('button')
    title.type = 'button'
    title.className = 'smart-feed-saved-name'
    title.textContent = area.name
    title.addEventListener('click', () => jumpToFeed(area))
    item.append(title)
    const meta = document.createElement('p')
    meta.className = 'fine'
    meta.textContent = watchGeometryLabel(area.geometry)
    item.append(meta)
    const row = document.createElement('div')
    row.className = 'tool-row'
    const jump = document.createElement('button')
    jump.type = 'button'
    jump.className = 'header-btn'
    jump.textContent = 'Jump'
    jump.addEventListener('click', () => jumpToFeed(area))
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'header-btn'
    edit.textContent = 'Edit'
    edit.addEventListener('click', () => editFeed(area))
    const check = document.createElement('button')
    check.type = 'button'
    check.className = 'header-btn'
    check.textContent = 'Check updates'
    check.addEventListener('click', () => { void checkFeed(area) })
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'header-btn'
    del.textContent = 'Delete'
    del.addEventListener('click', () => {
      smartFeedStore = removeArea(smartFeedStore, area.id)
      persistSmartFeeds()
      if (smartFeedEditingId === area.id) resetSmartFeedDraft()
      if (smartFeedSelectedId === area.id) smartFeedSelectedId = ''
      renderSavedFeeds()
      refreshSmartFeedDraft()
    })
    row.append(jump, edit, check, del)
    item.append(row)
    list.append(item)
  }
  host.append(list)
}

function renderTopicToggles(selected = emptyTopics()) {
  const host = $('smart-feed-topics')
  host.replaceChildren()
  for (const topic of SMART_FEED_TOPICS) {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.dataset.topic = topic.id
    input.checked = selected.includes(topic.id)
    label.append(input, document.createTextNode(` ${topic.label}`))
    host.append(label)
  }
}

function smartFeedPrompt(): string {
  return smartFeedStatusCopy({
    mode: watchMode(),
    hasGeometry: draftGeometry() != null,
    topicCount: selectedTopics().length,
  })
}

function showSmartFeedPrompt(message = smartFeedPrompt()) {
  smartFeedEvalToken += 1
  smartFeedHits = []
  $('whats-new').replaceChildren()
  $('whats-new-count').textContent = message
  $('watch-coverage').textContent = ''
  $('smart-feed-empty').textContent = message
  $('smart-feed-empty').hidden = !message
}

let smartFeedPolygonCleared = false

function smartFeedPolygonPresent(): boolean {
  if (smartFeedDraw.length > 0 || smartFeedStroke.length > 0) return true
  if (smartFeedDraft?.geometry.kind === 'polygon') return true
  const editing = smartFeedStore.areas.find(area => area.id === smartFeedEditingId)
  return !smartFeedPolygonCleared && editing?.geometry.kind === 'polygon'
}

/** Wipe the drawn polygon, applied or not, so the user can start over from the sidebar. */
function clearSmartFeedPolygon() {
  stopSmartFeedStroke()
  smartFeedDraw = []
  smartFeedStroke = []
  smartFeedDrawing = false
  if (smartFeedDraft?.geometry.kind === 'polygon') smartFeedDraft = null
  smartFeedPolygonCleared = true
  setSmartFeedSaveNote('')
  refreshSmartFeedDraft()
  const note = document.getElementById('watch-polygon-note')
  if (note) note.textContent = 'Drag on the map to draw a border, or switch to Points.'
}

function renderAreaWatch() {
  const mode = watchMode()
  $('watch-radius').hidden = mode !== 'radius'
  $('watch-polygon').hidden = mode !== 'polygon'
  const boundaryPanel = document.getElementById('watch-boundary')
  if (boundaryPanel) boundaryPanel.hidden = mode !== 'boundary'
  const point = smartFeedPin
  $('watch-point').textContent = point
    ? `Pin ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}. Drag the pin or click the map to move it.`
    : 'Click the map to place a pin. Drag the pin to move it.'
  $('watch-polygon-note').textContent = smartFeedDrawing
    ? (smartFeedDrawTool === 'points'
      ? `${smartFeedDraw.length} corners. Click the map, then Apply.`
      : 'Drag on the map to draw a border.')
    : smartFeedDraw.length >= 3
      ? `Drawn area ready${watchAreaLabel({ kind: 'polygon', ring: closeRing(smartFeedDraw as SmartFeedLngLat[]) }) ? ` · ${watchAreaLabel({ kind: 'polygon', ring: closeRing(smartFeedDraw as SmartFeedLngLat[]) })}` : ''}.`
      : 'Drag on the map to draw a border, or switch to Points.'
  const clearPolygon = document.getElementById('smart-feed-clear-polygon') as HTMLButtonElement | null
  if (clearPolygon) clearPolygon.disabled = !smartFeedPolygonPresent()
  const boundaryNote = document.getElementById('watch-boundary-note')
  if (boundaryNote) {
    boundaryNote.textContent = smartFeedBoundary
      ? `${smartFeedBoundary.name} is highlighted on the map.`
      : 'Click a highlighted boundary on the map, or pick one from the list.'
  }
  const prompt = smartFeedPrompt()
  $('smart-feed-empty').textContent = prompt || SMART_FEED_EMPTY_HINT
  $('smart-feed-empty').hidden = !prompt
  paintSmartFeedOverlay()
  syncSmartFeedPinMarker()
  syncSmartFeedMapChrome()
}

function refreshSmartFeedDraft() {
  renderAreaWatch()
  const area = currentDraftArea()
  if (area) void evaluateArea(area)
  else showSmartFeedPrompt()
}

function resetSmartFeedDraft() {
  smartFeedPolygonCleared = false
  smartFeedDraft = null
  smartFeedHits = []
  smartFeedDraw = []
  smartFeedDrawing = false
  smartFeedDrawTool = 'freehand'
  smartFeedStroke = []
  smartFeedStrokeActive = false
  smartFeedEditingId = ''
  smartFeedSelectedId = ''
  smartFeedPin = null
  smartFeedBoundary = null
  smartFeedBoundaryHover = ''
  smartFeedEvalToken += 1
  const name = document.getElementById('smart-feed-name') as HTMLInputElement | null
  if (name) name.value = ''
  const search = document.getElementById('smart-feed-boundary-search') as HTMLInputElement | null
  if (search) search.value = ''
  const radiusMode = document.querySelector<HTMLInputElement>('input[name="watch-mode"][value="radius"]')
  if (radiusMode) radiusMode.checked = true
  const miles = document.querySelector<HTMLInputElement>('input[name="watch-miles"][value="15"]')
  if (miles) miles.checked = true
  renderTopicToggles(emptyTopics())
  const topics = document.querySelector('#area-watch details.smart-feed-more') as HTMLDetailsElement | null
  if (topics) topics.open = false
  const diff = document.getElementById('smart-feed-diff')
  if (diff) {
    diff.hidden = true
    diff.textContent = ''
  }
  stopSmartFeedStroke()
}

function hitRow(hit: FeedHit): HTMLLIElement {
  const li = document.createElement('li')
  const title = document.createElement('p')
  title.textContent = `${hit.date || 'Undated'} · ${hit.title}`
  li.append(title)
  const meta = document.createElement('p')
  meta.className = 'fine'
  meta.textContent = `${hit.topic}${hit.source ? ` · ${hit.source}` : ''}`
  li.append(meta)
  if (hit.url) {
    const link = document.createElement('a')
    link.href = hit.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = 'Source'
    li.append(link)
  }
  return li
}

async function loadDisputePoints(): Promise<Array<{ id: string; title: string; url: string; source: string; lat: number; lng: number }>> {
  try {
    const res = await fetch('/data/disputes.geojson')
    if (!res.ok) return []
    const data = await res.json() as { features?: Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: number[] } }> }
    const out: Array<{ id: string; title: string; url: string; source: string; lat: number; lng: number }> = []
    for (const feature of data.features || []) {
      if (feature.geometry?.type !== 'Point' || !feature.geometry.coordinates) continue
      const [lng, lat] = feature.geometry.coordinates
      const wr = String(feature.properties?.wr || '')
      const caseNumber = String(feature.properties?.case || wr)
      out.push({
        id: caseNumber || wr,
        title: caseNumber ? `Dispute ${caseNumber}` : `Dispute ${wr}`,
        url: String(feature.properties?.doc || ''),
        source: 'Published dispute marks',
        lat,
        lng,
      })
    }
    return out
  } catch {
    return []
  }
}

async function collectAreaHits(area: SmartFeedArea): Promise<FeedEvaluation> {
  await Promise.all([loadCurtailments(), loadChanges()])
  const disputes = await loadDisputePoints()
  const curtailments = curtailmentRecords.map(record => ({
    id: record.id,
    title: record.title,
    date: record.effectiveDate || '',
    url: record.sourceUrl,
    source: record.agency,
    lat: record.centroid[1],
    lng: record.centroid[0],
  }))
  const transfers = (changesCatalog?.items || [])
    .filter(item => typeof item.lat === 'number' && typeof item.lon === 'number')
    .map(item => ({
      id: item.id,
      title: `${item.record} · ${item.summary || item.kind}`,
      date: item.date,
      url: item.url,
      source: item.state,
      lat: item.lat as number,
      lng: item.lon as number,
    }))
  let permits: Array<{ id: string; title: string; date: string; url: string; source: string }> | undefined
  let permitCountyUnknown = false
  let smartFeedPermitCounties: string[] | undefined
  if (area.topics.includes('permits')) {
    const center = watchCenter(area.geometry)
    const stateName = catalog.states.find(state => state.id === stateIdAt(center.lng, center.lat))?.name || ''
    // Federal Register notices have no coordinates. Only notices that name a county
    // overlapping the watch area count as "in this area".
    const counties = await lookupWatchCounties(area.geometry)
    if (!counties) {
      permits = []
      permitCountyUnknown = true
    } else {
      const names = counties.map(county => county.name)
      smartFeedPermitCounties = names
      try {
        const res = await fetch(federalRegisterCountyUrl(stateName, names), { signal: AbortSignal.timeout(10000) })
        permits = res.ok ? filterPermitsByCounties(parseFederalRegister(await res.json(), stateName), names) : undefined
      } catch {
        permits = undefined
      }
    }
  } else {
    permits = []
  }
  let wildfire: Array<{ id: string; title: string; lat: number; lng: number; source: string }> | undefined
  if (area.topics.includes('wildfire')) {
    try {
      const box = watchBounds(area.geometry)
      const res = await fetch(currentIncidentQueryUrl(box), { signal: AbortSignal.timeout(10000) })
      if (!res.ok) wildfire = undefined
      else {
        wildfire = currentIncidentFeatures(await res.json()).flatMap(feature => {
          if (feature.geometry.type !== 'Point') return []
          const [lng, lat] = feature.geometry.coordinates
          return [{
            id: String(feature.id || feature.properties?.incident || `${lng},${lat}`),
            title: String(feature.properties?.incident || 'Active incident'),
            lat,
            lng,
            source: 'NIFC / WFIGS',
          }]
        })
      }
    } catch {
      wildfire = undefined
    }
  } else {
    wildfire = []
  }
  const evaluation = evaluateLocalHits(area, { disputes, curtailments, transfers, permits, wildfire, permitCountyUnknown, permitCounties: smartFeedPermitCounties })
  return evaluation
}

async function evaluateArea(area: SmartFeedArea): Promise<FeedHit[]> {
  const token = ++smartFeedEvalToken
  const evaluation = await collectAreaHits(area)
  if (token !== smartFeedEvalToken) return evaluation.hits
  smartFeedHits = evaluation.hits
  const list = $('whats-new')
  list.replaceChildren()
  for (const hit of evaluation.hits.slice(0, 40)) list.append(hitRow(hit))
  $('whats-new-count').textContent = evaluation.hits.length
    ? `${evaluation.hits.length.toLocaleString('en-US')} published items in this area.`
    : 'No published items matched this area.'
  $('watch-coverage').textContent = evaluation.topics.map(topic => `${topic.label}: ${topic.note}`).join(' ')
  $('smart-feed-empty').hidden = true
  return evaluation.hits
}

async function checkFeed(area: SmartFeedArea) {
  const hits = await evaluateArea(area)
  const diff = diffCheck(area.lastItemIds, hits.map(hit => hit.id))
  const note = $('smart-feed-diff')
  note.hidden = false
  if (!area.lastCheckAt) note.textContent = `First check. ${hits.length} items now.`
  else if (!diff.added.length && !diff.gone.length) note.textContent = `No change since ${area.lastCheckAt}.`
  else note.textContent = `${diff.added.length} new, ${diff.gone.length} gone since ${area.lastCheckAt}.`
  const next = {
    ...area,
    lastCheckAt: new Date().toISOString().slice(0, 10),
    lastItemIds: hits.map(hit => hit.id),
  }
  if (smartFeedStore.areas.some(item => item.id === area.id)) {
    smartFeedStore = upsertArea(smartFeedStore, next)
    persistSmartFeeds()
    renderSavedFeeds()
  }
  smartFeedDraft = next
}

function loadFeedIntoForm(area: SmartFeedArea) {
  smartFeedPolygonCleared = false
  smartFeedEditingId = area.id
  smartFeedSelectedId = area.id
  smartFeedDraft = area
  smartFeedDrawing = false
  smartFeedStroke = []
  ;($('smart-feed-name') as HTMLInputElement).value = area.name
  const modeValue = area.geometry.kind === 'polygon' ? 'polygon' : area.geometry.kind === 'boundary' ? 'boundary' : 'radius'
  const mode = document.querySelector<HTMLInputElement>(`input[name="watch-mode"][value="${modeValue}"]`)
  if (mode && !mode.closest('[hidden]')) mode.checked = true
  else {
    const polygon = document.querySelector<HTMLInputElement>('input[name="watch-mode"][value="polygon"]')
    if (area.geometry.kind === 'boundary' && polygon) {
      polygon.checked = true
    }
  }
  smartFeedPin = null
  smartFeedDraw = []
  smartFeedBoundary = null
  if (area.geometry.kind === 'radius') {
    smartFeedPin = { lat: area.geometry.lat, lng: area.geometry.lng }
    const miles = document.querySelector<HTMLInputElement>(`input[name="watch-miles"][value="${area.geometry.miles}"]`)
    if (miles) miles.checked = true
  } else if (area.geometry.kind === 'polygon') {
    smartFeedDraw = openRing(area.geometry.ring as SmartFeedLngLat[])
  } else {
    smartFeedBoundary = area.geometry
    smartFeedBoundaryUnit = area.geometry.unit
    if (mode?.closest('[hidden]')) {
      const polygon = document.querySelector<HTMLInputElement>('input[name="watch-mode"][value="polygon"]')
      if (polygon) polygon.checked = true
      smartFeedDraw = []
    }
  }
  renderTopicToggles(area.topics)
  renderSavedFeeds()
  renderAreaWatch()
}

function jumpToFeed(area: SmartFeedArea) {
  loadFeedIntoForm(area)
  fitSmartFeedGeometry(area.geometry)
  void evaluateArea(area)
}

function editFeed(area: SmartFeedArea) {
  jumpToFeed(area)
}

function smartFeedUpdatesSection(): HTMLDetailsElement | null {
  return document.getElementById('whats-new')?.closest('details') as HTMLDetailsElement | null
}

function saveCurrentFeed() {
  const committed = commitDraftPolygon()
  // Topics start unchecked. Saving an area with none checked watches the default live topics
  // instead of refusing to save.
  if (!selectedTopics().length && draftGeometry()) {
    renderTopicToggles(defaultTopics())
    setSmartFeedSaveNote('')
  }
  const area = currentDraftArea()
  if (!area) {
    const mode = watchMode()
    const noAreaMessage = mode === 'polygon'
      ? (smartFeedDraw.length > 0
        ? 'Add at least 3 corners to the drawn area, then Save area.'
        : 'Draw an area on the map first, then Save area.')
      : mode === 'boundary'
        ? 'Click a published boundary on the map, or pick one from the list.'
        : smartFeedPin
          ? ''
          : 'Click the map to place a pin.'
    const message = (!draftGeometry() && noAreaMessage) || smartFeedPrompt() || (
      selectedTopics().length
        ? (watchMode() === 'polygon'
          ? (smartFeedDraw.length > 0
            ? 'Add at least 3 corners to the drawn area, then Save area.'
            : 'Draw an area on the map first, then Save area.')
          : watchMode() === 'boundary'
            ? 'Click a published boundary on the map, or pick one from the list.'
            : 'Click the map to place a pin.')
        : 'Select one or more topics to see matching items.'
    )
    showSmartFeedPrompt(message)
    setSmartFeedSaveNote(message)
    if (committed) refreshSmartFeedDraft()
    return
  }
  setSmartFeedSaveNote('')
  smartFeedStore = upsertArea(smartFeedStore, area)
  persistSmartFeeds()
  smartFeedEditingId = area.id
  smartFeedSelectedId = area.id
  smartFeedDraft = area
  smartFeedDrawing = false
  smartFeedStroke = []
  smartFeedStrokeActive = false
  const topics = document.querySelector('#area-watch details.smart-feed-more') as HTMLDetailsElement | null
  if (topics) topics.open = false
  const updates = smartFeedUpdatesSection()
  if (updates) updates.open = true
  renderSavedFeeds()
  renderAreaWatch()
  paintSmartFeedOverlay()
  syncSmartFeedMapChrome()
  const savedNote = 'Saved "' + area.name + '".'
  $('whats-new-count').textContent = savedNote + ' Checking updates…'
  void evaluateArea(area).then(hits => {
    if (smartFeedSelectedId !== area.id) return
    $('whats-new-count').textContent = hits.length
      ? savedNote + ' ' + hits.length.toLocaleString('en-US') + ' published ' + (hits.length === 1 ? 'item' : 'items') + ' in this area.'
      : savedNote + ' 0 matching updates in this area yet.'
    // Keep the saved-area list in view; only scroll down if the updates heading is off screen.
    const body = document.querySelector('#area-watch .smart-feed-body')
    const heading = updates?.querySelector('summary')
    if (body && heading) {
      const b = body.getBoundingClientRect()
      const h = heading.getBoundingClientRect()
      if (h.bottom > b.bottom || h.top < b.top) heading.scrollIntoView({ block: 'nearest' })
    }
  })
}

function dockSmartFeedPanel() {
  const dialog = document.getElementById('area-watch')
  const main = document.querySelector('main')
  const details = document.getElementById('details')
  if (!dialog || !main || !details) return
  if (dialog.parentElement !== main) main.insertBefore(dialog, details.nextSibling)
}

async function openAreaWatch() {
  dockSmartFeedPanel()
  ensureSmartFeedLayers()
  resetSmartFeedDraft()
  renderSavedFeeds()
  setSmartFeedSaveNote('')
  refreshSmartFeedDraft()
  const dialog = $('area-watch') as HTMLDialogElement
  if (!dialog.open) dialog.show()
  document.body.classList.add('smart-feed-open')
  await refreshSmartFeedBoundaries()
  paintSmartFeedOverlay()
  syncSmartFeedMapChrome()
}

function handleSmartFeedMapClick(lng: number, lat: number, point?: { x: number; y: number }): boolean {
  const dialog = document.getElementById('area-watch') as HTMLDialogElement | null
  if (!dialog?.open) return false
  if (watchMode() === 'polygon' && smartFeedDrawing) {
    return true
  }
  if (watchMode() === 'boundary') {
    const hit = boundaryAtPoint(visibleBoundaryChoices(), lng, lat)
    if (hit) {
      applyBoundaryChoice(hit)
      return true
    }
    return true
  }
  if (watchMode() === 'radius') {
    smartFeedPin = { lat, lng }
    refreshSmartFeedDraft()
    fitSmartFeedGeometry({ kind: 'radius', lat, lng, miles: watchMiles() })
    return true
  }
  if (watchMode() === 'polygon') return true
  if (point && map.getLayer('smart-feeds-fill')) {
    const hits = map.queryRenderedFeatures([point.x, point.y], { layers: ['smart-feeds-fill'] })
    const id = hits[0]?.properties?.id
    const area = smartFeedStore.areas.find(item => item.id === String(id || ''))
    if (area) {
      jumpToFeed(area)
      return true
    }
  }
  return false
}

function persistStars() {
  try { localStorage.setItem(STAR_KEY, saveWatch(starStore)) } catch { /* private mode */ }
}

function appendInspectorActions(
  host: HTMLElement,
  opts: { spot?: { lat: number; lon: number } | null; star?: WatchItem | null },
) {
  const bar = document.createElement('div')
  bar.className = 'inspector-actions'
  if (opts.spot) {
    const spotBtn = document.createElement('button')
    spotBtn.type = 'button'
    spotBtn.className = 'text-link'
    spotBtn.textContent = "What's here"
    spotBtn.addEventListener('click', () => { void openSpotReport(opts.spot!.lat, opts.spot!.lon) })
    bar.append(spotBtn)
  }
  if (opts.star) appendStar(bar, opts.star)
  if (bar.childElementCount) host.append(bar)
}

function appendStar(host: HTMLElement, item: WatchItem) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'header-btn star-toggle'
  const paint = () => {
    const on = isStarred(starStore, item.kind, item.id)
    const what = item.kind === 'right' ? 'this right' : 'this place'
    button.textContent = on ? 'Unstar' : 'Star'
    button.setAttribute('aria-pressed', on ? 'true' : 'false')
    button.setAttribute('aria-label', on ? `Unstar ${what}` : `Star ${what}`)
    noteControl(button, on
      ? 'Saved in this browser. This does not send alerts.'
      : 'Save in this browser. This does not send alerts.')
  }
  paint()
  button.addEventListener('click', () => {
    const added = item.added || new Date().toISOString().slice(0, 10)
    starStore = toggleStar(starStore, { ...item, added })
    persistStars()
    paint()
  })
  host.append(button)
}

function activityQuery(type = ''): Parameters<typeof filterNotices>[1] {
  const days = Number((document.getElementById('activity-days') as HTMLSelectElement | null)?.value) || 90
  const picked = selectedArea()
  return {
    state: activeState?.id || '',
    area: picked && picked.kind !== 'division' ? picked.code : '',
    division: picked?.kind === 'division' ? picked.n : null,
    days,
    type: type || undefined,
    today: new Date().toISOString().slice(0, 10),
  }
}

function visibleActivity(type = activityType): AreaNotice[] {
  return filterNotices(activityNotices, activityQuery(type))
}

function noticePlace(notice: AreaNotice): string {
  if (activeState?.id === notice.state && notice.area && notice.place.startsWith('Basin ')) {
    const row = basinRows.find(item => (item.id || String(item.b ?? '')) === notice.area)
    if (row) return areaOptionLabel(activeState.id, row)
  }
  return notice.place
}

function syncActivityLayer() {
  if (!map?.isStyleLoaded()) return
  const features = visibleActivity()
    .filter(notice => notice.lat != null && notice.lon != null)
    .map(notice => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [notice.lon as number, notice.lat as number] },
      properties: { id: notice.id },
    }))
  const data = { type: 'FeatureCollection' as const, features }
  const source = map.getSource('events') as maplibregl.GeoJSONSource | undefined
  if (source) source.setData(data)
  else {
    map.addSource('events', { type: 'geojson', data })
    map.addLayer({
      id: 'events-points',
      type: 'circle',
      source: 'events',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3, 12, 5],
        'circle-color': '#c2410c',
        'circle-opacity': 0.95,
        'circle-stroke-width': 1.25,
        'circle-stroke-color': '#ffffff',
      },
    })
  }
  raisePointLayers()
}

function renderActivity() {
  const list = document.getElementById('activity-list')
  if (!list) return
  const untyped = visibleActivity('')
  if (activityType && !untyped.some(notice => notice.type === activityType)) activityType = ''
  const chips = $('activity-chips')
  chips.replaceChildren()
  chips.hidden = untyped.length === 0
  const counts = new Map<string, number>()
  for (const notice of untyped) counts.set(notice.type, (counts.get(notice.type) || 0) + 1)
  const addChip = (type: string, label: string, count: number) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'chip'
    button.setAttribute('aria-pressed', activityType === type ? 'true' : 'false')
    button.textContent = `${label} ${count}`
    button.addEventListener('click', () => {
      activityType = type
      renderActivity()
    })
    chips.append(button)
  }
  addChip('', 'All', untyped.length)
  for (const type of ACTIVITY_TYPES) {
    const count = counts.get(type) || 0
    if (count) addChip(type, noticeLabel(type), count)
  }
  const rows = visibleActivity()
  list.replaceChildren()
  for (const notice of rows) {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'search-hit activity-hit'
    const meta = document.createElement('span')
    meta.className = 'activity-meta'
    meta.textContent = notice.protest
      ? `${notice.date} · ${noticeLabel(notice.type)} · Protest window ${formatCalendarDate(notice.protest)}`
      : `${notice.date} · ${noticeLabel(notice.type)}`
    const title = document.createElement('span')
    title.className = 'activity-title'
    title.textContent = notice.title
    const place = document.createElement('span')
    place.className = 'activity-place'
    place.textContent = noticePlace(notice)
    button.append(meta, title, place)
    button.addEventListener('click', () => openNotice(notice))
    item.append(button)
    list.append(item)
  }
  const none = $('activity-none')
  none.textContent = selectedArea() ? 'No dated activity for this area.' : 'No dated activity for this state.'
  none.hidden = rows.length > 0
  syncActivityLayer()
}

function showNotice(notice: AreaNotice) {
  if (selectedPou) setPouFlag(selectedPou, 'selected', false)
  selectedPou = null
  selection = null
  clearLinks()
  $('details-heading').textContent = 'Area activity'
  resetLidarSession()
  const host = $('details-content')
  host.replaceChildren()
  const fields: Array<[string, string]> = [
    ['Type', noticeLabel(notice.type)],
    ['Date', notice.date],
    ['Place', noticePlace(notice)],
    ['Title', notice.title],
  ]
  if (notice.protest) {
    const window = protestWindowFromNotice({ ...notice, recordId: notice.recordId || notice.id })
    if (window) appendDisputeChips(host, disputeChips([], [window]))
  }
  if (notice.applicationDate) fields.push(['Application date', notice.applicationDate])
  if (notice.summary) fields.push(['Summary', notice.summary])
  if (notice.source) fields.push(['Source', notice.source])
  for (const [label, value] of fields) {
    const row = document.createElement('p')
    const strong = document.createElement('strong')
    strong.textContent = `${label}: `
    row.append(strong, document.createTextNode(value))
    host.append(row)
  }
  if (notice.example) {
    const note = document.createElement('p')
    note.className = 'fine'
    note.textContent = 'Sample notice. An agency did not issue it.'
    host.append(note)
  }
  const source = document.createElement('a')
  source.href = notice.url
  source.target = '_blank'
  source.rel = 'noopener noreferrer'
  source.textContent = 'Source notice'
  host.append(source)
  $('details').classList.add('open')
  writeHash()
}

function openNotice(notice: AreaNotice) {
  const dialog = document.getElementById('activity-dialog') as HTMLDialogElement | null
  if (dialog?.open) dialog.close()
  if (notice.recordId && WATER_NOTICE_TYPES.has(notice.type)) {
    void focusLinkedRight(notice.recordId)
    return
  }
  if (notice.lat != null && notice.lon != null) {
    map.flyTo({ center: [notice.lon, notice.lat], zoom: Math.max(map.getZoom(), 11) })
  }
  showNotice(notice)
}

function openActivityDialog() {
  renderActivity()
  const dialog = $('activity-dialog') as HTMLDialogElement
  if (!dialog.open) dialog.showModal()
  $('activity-title').focus()
}

let activityLoad: Promise<void> | null = null

async function loadActivity() {
  if (!activityLoad) activityLoad = fetchActivity()
  await activityLoad
}

async function fetchActivity() {
  try {
    const res = await fetch('/data/activity/notices.json')
    if (res.ok) activityNotices = parseNoticeCatalog(await res.json())
  } catch {
    activityNotices = []
  }
  try {
    const indexRes = await fetch('/data/events/index.json')
    if (indexRes.ok && (indexRes.headers.get('content-type') || '').includes('json')) {
      const index = await indexRes.json() as { count?: number; example?: boolean; log?: string }
      if (index.count) {
        const logRes = await fetch(index.log || '/data/events/all.jsonl')
        if (logRes.ok) {
          activityEvents = parseEventLog(await logRes.text())
          activityExample = Boolean(index.example)
          activityNotices = withFreshWater(activityNotices, mergeWaterNotices(activityEvents))
        }
      }
    }
  } catch {
    /* the snapshot stays in place when the nightly log is absent */
  }
  const example = document.getElementById('activity-example')
  if (example) example.hidden = !activityExample
  renderActivity()
}

function wire() {
  apiModal = bindApiModal(() => writeHash())
  $('about-btn').addEventListener('click', () => {
    const dialog = $('about-dialog') as HTMLDialogElement
    dialog.showModal()
    dialog.scrollTop = 0
    $('about-title').focus()
    const more = document.getElementById('more-menu')
    if (more instanceof HTMLDetailsElement) more.open = false
  })
  const resetLayers = document.getElementById('reset-layers')
  resetLayers?.addEventListener('click', () => resetLayersToDefaults())
  const moreMenu = document.getElementById('more-menu')
  if (moreMenu instanceof HTMLDetailsElement) {
    moreMenu.addEventListener('click', event => {
      const target = event.target
      if (target instanceof HTMLButtonElement) moreMenu.open = false
    })
    document.addEventListener('pointerdown', event => {
      if (!moreMenu.open) return
      if (event.target instanceof Node && moreMenu.contains(event.target)) return
      moreMenu.open = false
    })
  }
  $('copy-view').addEventListener('click', () => {
    writeHash()
    void copyText($('copy-view') as HTMLButtonElement, location.href)
  })
  $('support-btn').addEventListener('click', () => {
    ($('support-dialog') as HTMLDialogElement).showModal()
    void loadSupport()
  })
  $('watchlist-btn').addEventListener('click', () => openStarred())
  $('area-activity-btn').addEventListener('click', () => openActivityDialog())
  $('area-watch-btn').addEventListener('click', () => { void openAreaWatch() })
  $('area-watch-close').addEventListener('click', () => closeSmartFeedDialog())
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    const dialog = document.getElementById('area-watch') as HTMLDialogElement | null
    if (!dialog?.open) return
    event.preventDefault()
    closeSmartFeedDialog()
  })
  $('smart-feed-save').addEventListener('click', () => saveCurrentFeed())
  $('smart-feed-check').addEventListener('click', () => {
    if (commitDraftPolygon()) renderAreaWatch()
    const area = currentDraftArea()
    if (area) void checkFeed(area)
    else showSmartFeedPrompt()
  })
  $('smart-feed-draw').addEventListener('click', () => startSmartFeedDrawing())
  $('smart-feed-clear-polygon').addEventListener('click', () => clearSmartFeedPolygon())
  $('smart-feed-finish').addEventListener('click', () => {
    if (commitDraftPolygon()) refreshSmartFeedDraft()
  })
  $('smart-feed-tool-draw').addEventListener('click', () => {
    smartFeedDrawTool = 'freehand'
    if (!smartFeedDrawing) startSmartFeedDrawing()
    else syncSmartFeedMapChrome()
  })
  $('smart-feed-tool-points').addEventListener('click', () => {
    smartFeedDrawTool = 'points'
    smartFeedDrawing = true
    syncSmartFeedMapChrome()
    renderAreaWatch()
  })
  $('smart-feed-redraw').addEventListener('click', () => startSmartFeedDrawing())
  $('smart-feed-clear').addEventListener('click', () => {
    smartFeedDraw = []
    smartFeedStroke = []
    smartFeedDrawing = true
    refreshSmartFeedDraft()
  })
  $('smart-feed-cancel').addEventListener('click', () => {
    smartFeedDrawing = false
    smartFeedStroke = []
    if (smartFeedDraft?.geometry.kind === 'polygon') smartFeedDraw = openRing(smartFeedDraft.geometry.ring as SmartFeedLngLat[])
    else smartFeedDraw = []
    refreshSmartFeedDraft()
  })
  $('smart-feed-apply').addEventListener('click', () => {
    if (commitDraftPolygon()) refreshSmartFeedDraft()
  })
  $('smart-feed-boundary-select').addEventListener('change', () => {
    const select = $('smart-feed-boundary-select') as HTMLSelectElement
    const choice = smartFeedBoundaryChoices.find(item => item.key === select.value)
    if (choice) applyBoundaryChoice(choice)
  })
  $('smart-feed-boundary-search').addEventListener('input', () => renderBoundaryControls())
  $('smart-feed-geojson').addEventListener('click', () => {
    const area = currentDraftArea()
    if (!area) return
    downloadText(`${area.name.replace(/\s+/g, '-').toLowerCase()}.geojson`, 'application/geo+json', JSON.stringify({
      type: 'FeatureCollection',
      features: [geometryToFeature(area)],
    }, null, 2))
  })
  $('smart-feed-json').addEventListener('click', () => {
    const area = currentDraftArea()
    if (!area) return
    downloadText(`${area.name.replace(/\s+/g, '-').toLowerCase()}-smart-feed.json`, 'application/json', JSON.stringify(smartFeedSpec(area, smartFeedHits), null, 2))
  })
  $('smart-feed-rss').addEventListener('click', () => {
    const area = currentDraftArea()
    if (!area) return
    downloadText(`${area.name.replace(/\s+/g, '-').toLowerCase()}-smart-feed.rss`, 'application/rss+xml', smartFeedRss(area, smartFeedHits))
  })
  $('area-watch').addEventListener('change', event => {
    const target = event.target
    if (target instanceof HTMLInputElement && target.name === 'watch-mode') {
      if (target.value === 'polygon' && smartFeedDraw.length < 3) startSmartFeedDrawing()
      if (target.value === 'boundary') void refreshSmartFeedBoundaries()
    }
    if (target instanceof HTMLInputElement && target.name === 'watch-miles' && smartFeedPin) {
      fitSmartFeedGeometry({ kind: 'radius', lat: smartFeedPin.lat, lng: smartFeedPin.lng, miles: watchMiles() })
    }
    refreshSmartFeedDraft()
  })
  $('area-watch').addEventListener('submit', event => event.preventDefault())
  wireWaypointEvents()
  wireOfflineUi({
    getMap: () => map || null,
    getStateId: () => selectedStateId(),
    getAreasPath: () => activeState?.areasPath,
    getLayers: () => registry.layers,
    closeOtherDrawers: () => closeWaypointDrawer(),
  })
  window.addEventListener('online', syncOfflineBadge)
  window.addEventListener('offline', () => {
    syncOfflineBadge()
    setOfflineLayerNote(OFFLINE_LAYER_NOTE)
  })
  syncOfflineBadge()
  $('close-details').addEventListener('click', closeDetails)
  $('save-pin').addEventListener('click', () => saveTempClickPin())
  const toggleSheet = () => {
    const open = document.body.classList.toggle('sheet-expanded')
    const narrow = window.matchMedia('(max-width: 768px)').matches
    document.body.classList.toggle('sheet-collapsed', narrow && !open)
    const handle = $('sheet-handle')
    handle.setAttribute('aria-expanded', open ? 'true' : 'false')
    const label = handle.querySelector('.sheet-handle-label')
    if (label) label.textContent = open ? 'Hide tools' : 'Show tools'
    $('layers-fab').setAttribute('aria-expanded', open ? 'true' : 'false')
  }
  $('sheet-handle').addEventListener('click', toggleSheet)
  $('layers-fab').addEventListener('click', toggleSheet)
  if (!locateStatus) {
    const locateHost = document.getElementById('locate-status')
    if (locateHost) locateStatus = bindLocateStatus(locateHost)
  }
  wireTerrain3d()
  $('copy-summary').addEventListener('click', () => {
    void copyText($('copy-summary') as HTMLButtonElement, panelSummaryText())
  })
  $('print-summary').addEventListener('click', () => {
    document.body.classList.add('printing-dossier')
    window.print()
    window.setTimeout(() => document.body.classList.remove('printing-dossier'), 500)
  })
  document.querySelectorAll<HTMLInputElement>('input[name="basemap"]').forEach(button => {
    const pick = () => {
      setBasemap(button.value || 'satellite')
      writeHash()
    }
    button.addEventListener('change', pick)
    button.addEventListener('click', pick)
  })
  $('area').addEventListener('change', () => {
    const cutoff = document.getElementById('cutoff-year') as HTMLInputElement | null
    if (cutoff) cutoff.value = ''
    syncCutoffControl()
    applyFilters()
    fitBasin(basinNumber())
    renderActivity()
    writeHash()
  })
  $('imagery-year').addEventListener('input', () => {
    const slider = $('imagery-year') as HTMLInputElement
    slider.style.setProperty('--attr-min', slider.min)
    slider.style.setProperty('--attr-max', slider.max)
    slider.style.setProperty('--control-value', slider.value)
    applyImageryYear()
  })
  for (const id of ['filter-gw', 'filter-sw', 'year-min', 'year-max']) {
    $(id).addEventListener('change', applyFilters)
  }
  $('highlight-junior').addEventListener('change', applyJuniorHighlight)
  $('cutoff-year').addEventListener('change', applyJuniorHighlight)
  let timer = 0
  $('q').addEventListener('input', () => {
    window.clearTimeout(timer)
    const value = (document.getElementById('q') as HTMLInputElement).value
    // A pasted coordinate is parsed locally, so it needs no debounce.
    timer = window.setTimeout(() => { void runSearch(value) }, parseLatLon(value.trim()) ? 0 : 200)
  })
  $('q').addEventListener('keydown', event => {
    const key = (event as KeyboardEvent).key
    const hits = searchHits()
    if (key === 'ArrowDown' && hits.length) {
      event.preventDefault()
      markSearchActive(searchActive + 1)
      return
    }
    if (key === 'ArrowUp' && hits.length) {
      event.preventDefault()
      markSearchActive(searchActive <= 0 ? hits.length - 1 : searchActive - 1)
      return
    }
    if (key === 'Enter') {
      event.preventDefault()
      const input = event.target as HTMLInputElement
      const value = input.value.trim()
      if (value.length < 2) return
      trackMapEvent('search', { meta: 'submit' })
      // Enter must work before the debounce fires or while a lookup is still running.
      if (hits.length && searchActive >= 0) {
        hits[searchActive].click()
        return
      }
      window.clearTimeout(timer)
      void (async () => {
        if (settledQuery !== value || !searchHits().length) await runSearch(value)
        if (input.value.trim() !== value) return
        const ready = searchHits()
        ready[searchActive >= 0 ? searchActive : 0]?.click()
      })()
      return
    }
    if (key === 'Escape') closeSearchResults()
  })
  $('activity-days').addEventListener('change', renderActivity)
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
    if (dropPinArmed) {
      setDropMode(false)
      return
    }
    if (!$('details').classList.contains('open') && isFieldToolsDockOpen()) {
      closeFieldToolsDock()
      return
    }
    zonePopupZone = null
    landPopup?.remove()
    closeDetails()
  })
  syncSheet()
  if (fixtureParcel() && window.matchMedia('(max-width: 768px)').matches) {
    document.body.classList.add('sheet-expanded')
    document.body.classList.remove('sheet-collapsed')
    $('sheet-handle').setAttribute('aria-expanded', 'true')
  }
  window.addEventListener('resize', syncSheet)
  window.addEventListener('hashchange', () => {
    if (isApiHash(location.hash)) {
      apiModal?.open({ syncHash: false })
      return
    }
    if (apiModal?.holdsHash()) apiModal.close()
    void applyShare(parseShare(location.hash))
  })
}

async function openFixtureParcel() {
  if (!fixtureParcel()) return
  const layer = registry.layers.find(item => item.id === 'ut-parcels')
  if (!layer) return
  const res = await fetch('/data/fixtures/parcel.geojson')
  if (!res.ok) return
  const data = await res.json() as { features?: Array<{ properties?: Record<string, unknown>; geometry?: maplibregl.GeoJSONFeature['geometry'] }> }
  const feature = data.features?.[0]
  const props = feature?.properties
  if (!props) return
  const lon = -111.888
  const lat = 40.777
  const narrow = window.matchMedia('(max-width: 768px)').matches
  map.jumpTo({
    center: [lon, lat],
    zoom: 15,
    padding: narrow
      ? { top: 64, bottom: Math.round(window.innerHeight * 0.62) }
      : { top: 24, bottom: 24, left: 300, right: 360 },
  })
  if (!narrow) openDetails(layer, props, { geometry: feature?.geometry || null })
  showLandPopup([lon, lat], layer, props)
}

async function main() {
  registerServiceWorker()
  const [layersRes, statesRes, coverageRes] = await Promise.all([
    fetch('/data/layers.json'),
    fetch('/data/states.json'),
    fetch('/data/county-coverage.json'),
  ])
  registry = await layersRes.json() as Registry
  catalog = parseCatalog(await statesRes.json())
  if (coverageRes.ok) {
    const body = await coverageRes.json() as { counties?: unknown }
    coverageByCounty = indexCoverage(body.counties)
  }
  renderShell(registry)
  fillStates()
  await loadStateShapes()
  if (fixtureParcel()) {
    const utah = stateById(catalog, 'UT')
    if (utah) activeState = utah
  }
  if (stage2Fixture()) {
    const idaho = stateById(catalog, 'ID')
    if (idaho) activeState = idaho
  }
  try {
    const stored = loadWaypointState(localStorage.getItem(WAYPOINTS_KEY), localStorage.getItem(PIN_KEY))
    waypointState = stored.state
    if (stored.migrated) rememberWaypoints()
    const loaded = loadStarred(localStorage.getItem(STAR_KEY), localStorage.getItem(WATCH_KEY))
    starStore = loaded.store
    if (loaded.migrated) {
      localStorage.setItem(STAR_KEY, saveWatch(starStore))
      localStorage.removeItem(WATCH_KEY)
    }
  } catch {
    waypointState = emptyWaypointState()
    starStore = emptyWatch()
  }
  try {
    smartFeedStore = parseSmartFeeds(localStorage.getItem(SMART_FEEDS_KEY))
  } catch {
    smartFeedStore = emptySmartFeeds()
  }
  syncWaypointUi()
  renderToggles()
  renderAbout()
  wire()
  buildMap()
  fieldImports = setupFieldImports(map)
  if (mapLive) fieldImports.onMapReady()
  await loadAreas()
  await mapReady
  startMapAnalytics({ getState: selectedStateId })
  bindMapExplore(map)
  if (new URLSearchParams(location.search).get('panel') === 'area') void openAreaWatch()
  void loadImageryYears()
  const deepState = parseStateQuery(location.search)
  const deep = deepState ? stateById(catalog, deepState) : undefined
  const wantApi = isApiHash(location.hash)
  const incoming = parseShare(location.hash)
  if (deep && !incoming.lat) flyToState(deep, 0)
  await applyShare(incoming)
  await applyViewportScope(true)
  if (incoming.layers) {
    applySharedLayers(incoming.layers)
    syncLayerVisibility()
    syncGroupMasters()
    if (fieldLayerOn(RADAR_LAYER_ID)) startRadarPlayback()
    else stopRadarPlayback()
    syncWeatherChrome()
  }
  writeHash()
  if (wantApi) apiModal?.open({ syncHash: true })
  await openFixtureParcel()
  await loadDisputes()
  await loadCurtailments()
  await loadActivity()
  await loadChanges()
  await openStage2()
}

void main()
