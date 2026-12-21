/** Hunting units and public access.
 * Polygons are requested for the current view. The statewide files are not downloaded.
 * Surface management is the BLM cached map, plus a point query for the manager name.
 */

export const HUNT_MIN_ZOOM = 5
export const HUNT_MAX_SPAN = 14
export const ACCESS_MIN_ZOOM = 7
export const ACCESS_MAX_SPAN = 5

export type AccessKind = 'hunt' | 'access' | 'manager'

export interface AccessRecord {
  unit: string
  name: string
  label: string
  agency: string
  program: string
  manager: string
  href: string
  acres: string
  note: string
  noteLabel: string
}

interface ServiceDef {
  id: string
  kind: AccessKind
  query: string
  outFields: string
  where?: string
  agency: string
  program: string
  cap: string
}

const SERVICES: ServiceDef[] = [
  {
    id: 'id-gmu',
    kind: 'hunt',
    query: 'https://gisportal-idfg.idaho.gov/hosting/rest/services/Hunting/MapServer/3/query',
    outFields: 'NAME,Elk_Zone,regular_deer_url,elkZone_url_1,gmu_wtd_url',
    agency: 'Idaho Fish and Game',
    program: 'Game management unit',
    cap: '200',
  },
  {
    id: 'co-gmu',
    kind: 'hunt',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWAdminData/FeatureServer/6/query',
    outFields: 'GMUID,COUNTY',
    agency: 'Colorado Parks and Wildlife',
    program: 'Big game game management unit',
    cap: '300',
  },
  {
    id: 'mt-hunt',
    kind: 'hunt',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/admbnd/huntingDistricts/MapServer/11/query',
    outFields: 'DISTRICT,DEERWEBPAGE,ELKWEBPAGE,MAPLINK,REGYEAR',
    agency: 'Montana Fish, Wildlife & Parks',
    program: 'Deer, elk, and mountain lion district',
    cap: '200',
  },
  {
    id: 'ut-gmu',
    kind: 'hunt',
    query: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/WMUs/FeatureServer/0/query',
    outFields: 'Boundary_Name,Unit_ID',
    agency: 'Utah Division of Wildlife Resources',
    program: 'Mule deer wildlife management unit',
    cap: '200',
  },
  {
    id: 'wa-gmu',
    kind: 'hunt',
    query: 'https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/LocatorsWM/MapServer/5/query',
    outFields: 'GMU_Num,GMU_Name,WDFWReg_Num',
    agency: 'Washington Department of Fish and Wildlife',
    program: 'Game management unit',
    cap: '200',
  },
  {
    id: 'id-access',
    kind: 'access',
    query: 'https://gisportal-idfg.idaho.gov/hosting/rest/services/Access/Access/MapServer/1/query',
    outFields: 'NAME,ACTIVE,GeneralArea,Acreage',
    where: "ACTIVE='Y'",
    agency: 'Idaho Fish and Game',
    program: 'Access Yes!',
    cap: '200',
  },
  {
    id: 'co-trust',
    kind: 'access',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWAdminData/FeatureServer/5/query',
    outFields: 'PropName,PropType,Acres,CPW_URL',
    where: "PropType='STL'",
    agency: 'Colorado Parks and Wildlife',
    program: 'State Trust Land access',
    cap: '800',
  },
  {
    id: 'mt-block',
    kind: 'access',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/wild/hpNewBMA_MIL/MapServer/5/query',
    outFields: 'BMANUM,BMANAME,PTYPE,PDFMAP,ACCESSINFO',
    agency: 'Montana Fish, Wildlife & Parks',
    program: 'Block Management',
    cap: '800',
  },
  {
    id: 'or-wmu',
    kind: 'hunt',
    query: 'https://nrimp.dfw.state.or.us/arcgis/rest/services/ODFW_Admin/WildlifeManagementUnits/FeatureServer/0/query',
    outFields: 'UNIT_NUM,UNIT_NAME,Acres',
    agency: 'Oregon Department of Fish and Wildlife',
    program: 'Wildlife management unit',
    cap: '200',
  },
  {
    id: 'nv-hunt',
    kind: 'hunt',
    query: 'https://services.arcgis.com/RyxlXSfFi87rAosq/arcgis/rest/services/NDOW_Hunt_Units/FeatureServer/0/query',
    outFields: 'display_name,is_open,is_active',
    where: "is_active='true'",
    agency: 'Nevada Department of Wildlife',
    program: 'Hunt unit',
    cap: '200',
  },
  {
    id: 'wy-elk',
    kind: 'hunt',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/ElkHuntAreas/FeatureServer/0/query',
    outFields: 'HUNTAREA,HUNTNAME,HERDNAME,Region',
    agency: 'Wyoming Game and Fish Department',
    program: 'Elk hunt area',
    cap: '200',
  },
  {
    id: 'az-gmu',
    kind: 'hunt',
    query: 'https://services2.arcgis.com/os1CphwIyxBDDUGn/ArcGIS/rest/services/Game_Management_Units/FeatureServer/0/query',
    outFields: 'GMUNAME,GF_REGION,REG_NAME,ACRES,AGFDLink,HUNT',
    agency: 'Arizona Game and Fish Department',
    program: 'Game management unit',
    cap: '200',
  },
  {
    id: 'nm-gmu',
    kind: 'hunt',
    query: 'https://services2.arcgis.com/CjbW1bVhK4dB3WOa/arcgis/rest/services/NMDGF_Game_Management_Units_I_E__v2_WFL1/FeatureServer/0/query',
    outFields: 'GMU,ACRES,GMU_PDF,HUNT_INFO,BearZone,Cougar_Zone',
    agency: 'New Mexico Department of Wildlife',
    program: 'Game management unit',
    cap: '200',
  },
  {
    id: 'or-access',
    kind: 'access',
    query: 'https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/Access_and_Habitat_Boundaries_and_Open_Roads/FeatureServer/1/query',
    outFields: 'NAME,Full_name,Acres,OpenAccess',
    where: 'OpenAccess=1',
    agency: 'Oregon Department of Fish and Wildlife',
    program: 'Access and Habitat',
    cap: '200',
  },
  {
    id: 'or-wildlife',
    kind: 'access',
    query: 'https://services.arcgis.com/uUvqNMGPm7axC2dD/arcgis/rest/services/ODFW_Wildlife_Areas_v250417/FeatureServer/0/query',
    outFields: 'AreaName,TractName,GIS_acres,OpenAccess',
    where: 'OpenAccess=1',
    agency: 'Oregon Department of Fish and Wildlife',
    program: 'Wildlife area',
    cap: '200',
  },
  {
    id: 'wy-walkin',
    kind: 'access',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/WalkInHuntingBoundaries/FeatureServer/0/query',
    outFields: 'WIA_NO,COUNTY,Label,AccessDates,Acres,Species,WIH_Name',
    where: "Type='Boundary'",
    agency: 'Wyoming Game and Fish Department',
    program: 'Walk-in hunting',
    cap: '200',
  },
  {
    id: 'wy-hma',
    kind: 'access',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/HunterManagementAreaBoundaries/FeatureServer/0/query',
    outFields: 'HMA_NAME,Label,Acres,Species',
    where: "Type='Boundary'",
    agency: 'Wyoming Game and Fish Department',
    program: 'Hunter management area',
    cap: '200',
  },
  {
    id: 'wy-paa',
    kind: 'access',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/PublicAccessAreaBoundaries/FeatureServer/0/query',
    outFields: 'PAA_Name,Acres',
    agency: 'Wyoming Game and Fish Department',
    program: 'Public access area',
    cap: '400',
  },
  {
    id: 'wy-wif',
    kind: 'access',
    query: 'https://services6.arcgis.com/cWzdqIyxbijuhPLw/ArcGIS/rest/services/WalkInFishingBoundaries/FeatureServer/0/query',
    outFields: 'WIA_NO,Label,Acres,WaterName,WIF_Name',
    where: "Type='Boundary'",
    agency: 'Wyoming Game and Fish Department',
    program: 'Walk-in fishing',
    cap: '200',
  },
  {
    id: 'nv-wma',
    kind: 'access',
    query: 'https://services.arcgis.com/RyxlXSfFi87rAosq/arcgis/rest/services/NDOWWMAs/FeatureServer/0/query',
    outFields: 'WMA_NAME,WMA_CODE,GISACRES,STATUS',
    where: "STATUS IN ('Designated','Undesignated')",
    agency: 'Nevada Department of Wildlife',
    program: 'Wildlife management area',
    cap: '50',
  },
  {
    id: 'co-walkin',
    kind: 'access',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWAdminData/FeatureServer/12/query',
    outFields: 'COVER,URL,CLOSEDATE,BigGame',
    agency: 'Colorado Parks and Wildlife',
    program: 'Walk-in access',
    cap: '800',
  },
  {
    id: 'co-swa',
    kind: 'access',
    query: 'https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWAdminData/FeatureServer/5/query',
    outFields: 'PropName,PropType,Acres,CPW_URL',
    where: "PropType='SWA'",
    agency: 'Colorado Parks and Wildlife',
    program: 'State wildlife area',
    cap: '400',
  },
  {
    id: 'mt-fas',
    kind: 'access',
    query: 'https://fwp-gis.mt.gov/arcgis/rest/services/fwplnd/fwpLands/MapServer/2/query',
    outFields: 'NAME,ACRES,WEB_PAGE,PDFMAP',
    agency: 'Montana Fish, Wildlife & Parks',
    program: 'Fishing access site',
    cap: '400',
  },
  {
    id: 'id-fish',
    kind: 'access',
    query: 'https://gisportal-idfg.idaho.gov/hosting/rest/services/Access/IDFG_Fishing_and_Boating_Access_Sites_Public/FeatureServer/0/query',
    outFields: 'site_name,county,status,fishing_boating',
    where: "status='Active'",
    agency: 'Idaho Fish and Game',
    program: 'Fishing and boating access',
    cap: '400',
  },
  {
    id: 'ut-wma',
    kind: 'access',
    query: 'https://services.arcgis.com/ZzrwjTRez6FJiOq4/arcgis/rest/services/WMAs_WFL1/FeatureServer/0/query',
    outFields: 'Property_N,SUM_Area_ACRES',
    agency: 'Utah Division of Wildlife Resources',
    program: 'Wildlife management area',
    cap: '400',
  },
  {
    id: 'az-wma',
    kind: 'access',
    query: 'https://services2.arcgis.com/os1CphwIyxBDDUGn/ArcGIS/rest/services/Wildlife_Areas/FeatureServer/0/query',
    outFields: 'MasterName,PropertyType,Map_URL,hunting',
    agency: 'Arizona Game and Fish Department',
    program: 'Wildlife area',
    cap: '80',
  },
  {
    id: 'az-trust',
    kind: 'access',
    query: 'https://gisdata.azland.gov/server/rest/services/ASLD/Arizona_State_Trust_Land_Parcels/FeatureServer/0/query',
    outFields: 'id,parcelnumber,acres,openstatus,legaldescription,township,range,section',
    agency: 'Arizona State Land Department',
    program: 'State Trust Land',
    cap: '800',
  },
  {
    id: 'wa-access',
    kind: 'access',
    query: 'https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/HOPubMapService1/MapServer/2/query',
    outFields: 'PLHOName,ProjectTypeName,GMUName,HuntFeatureType',
    where: "HuntFeatureType=2 AND ProjectTypeName IN ('Feel Free to Hunt','Register to Hunt','Hunt by Reservation','Hunt by Written Permission')",
    agency: 'Washington Department of Fish and Wildlife',
    program: 'Private lands hunting access',
    cap: '400',
  },
  {
    id: 'wa-wla',
    kind: 'access',
    query: 'https://geodataservices.wdfw.wa.gov/arcgis/rest/services/MapServices/HOReferenceService/MapServer/6/query',
    outFields: 'WLA_Name,WLAU_Name,Region,AccessTypeIDDesc',
    agency: 'Washington Department of Fish and Wildlife',
    program: 'WDFW managed land',
    cap: '200',
  },
  {
    id: 'wa-dnr',
    kind: 'access',
    query: 'https://gis.dnr.wa.gov/site3/rest/services/Public_Boundaries/WADNR_PUBLIC_Managed_Lands/MapServer/1/query',
    outFields: 'PARCEL_NM,PARCEL_LABEL_NM,SURFACE_TRUST_NM,COUNTY_NM',
    agency: 'Washington Department of Natural Resources',
    program: 'DNR managed land',
    cap: '400',
  },
  {
    id: 'nm-trust',
    kind: 'access',
    query: 'https://mapservice.nmstatelands.org/arcgis/rest/services/Public/LandStatus_t/MapServer/0/query',
    outFields: 'Township,Range,Section,SUM_ParcelAcreageSurf',
    agency: 'New Mexico State Land Office',
    program: 'State Trust Land access',
    cap: '800',
  },
  {
    id: 'nm-access',
    kind: 'access',
    query: 'https://mapservice.nmstatelands.org/arcgis/rest/services/Public/Hunting_/MapServer/2/query',
    outFields: 'ID,Mode,Status,Structure',
    where: "Status='Open'",
    agency: 'New Mexico State Land Office',
    program: 'State trust land hunting access',
    cap: '400',
  },
  {
    id: 'ca-deer',
    kind: 'hunt',
    query: 'https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds342_fpu/FeatureServer/0/query',
    outFields: 'ZONE_LTR,Zone_Nam,sqmi',
    agency: 'California Department of Fish and Wildlife',
    program: 'Deer hunt zone',
    cap: '200',
  },
  {
    id: 'ca-wildlife',
    kind: 'access',
    query: 'https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds3077_fpu/FeatureServer/0/query',
    outFields: 'PROP_NAME,PROP_TYPE,ACCESS,LINK,REGION',
    where: "PROP_TYPE='Wildlife Area'",
    agency: 'California Department of Fish and Wildlife',
    program: 'Wildlife area',
    cap: '200',
  },
  {
    id: 'ca-reserve',
    kind: 'access',
    query: 'https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds3077_fpu/FeatureServer/0/query',
    outFields: 'PROP_NAME,PROP_TYPE,ACCESS,LINK,REGION',
    where: "PROP_TYPE='Ecological Reserve'",
    agency: 'California Department of Fish and Wildlife',
    program: 'Ecological reserve',
    cap: '200',
  },
  {
    id: 'ca-access',
    kind: 'access',
    query: 'https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/biosds3077_fpu/FeatureServer/0/query',
    outFields: 'PROP_NAME,PROP_TYPE,ACCESS,LINK,REGION',
    where: "PROP_TYPE='Public Access'",
    agency: 'California Department of Fish and Wildlife',
    program: 'Public access land',
    cap: '200',
  },
  {
    id: 'blm-access',
    kind: 'access',
    query: 'https://services1.arcgis.com/KbxwQRRfWyEYLgp4/arcgis/rest/services/BLM_Natl_PLAD_Line/FeatureServer/0/query',
    outFields: 'GEO_NAME,LEGAL_USE_TYPE,ESMNT_RIGHT_TYPE,PRPRTY_INTRST_TYPE,ACS_RGHTS_TYPE',
    where: "ACS_RGHTS_TYPE='Public' AND PRPRTY_INTRST_TYPE='Access Easement'",
    agency: 'Bureau of Land Management',
    program: 'Public access easement',
    cap: '800',
  },
  {
    id: 'blm-sma',
    kind: 'manager',
    query: 'https://gis.blm.gov/natl/rest/services/lands/BLM_Natl_SMA_Cached_with_PriUnk/MapServer/1/query',
    outFields: 'ADMIN_AGENCY_CODE,ADMIN_UNIT_NAME',
    agency: 'Bureau of Land Management',
    program: 'Surface Management Agency',
    cap: '5',
  },
  {
    id: 'ia-hunt',
    kind: 'access',
    query: 'https://programs.iowadnr.gov/geospatial/rest/services/Recreation/Recreation/MapServer/9/query',
    outFields: 'AREA_NAME,MANAGE,HABITAT,County,Acres,Hunt_Atlas_Link,Atlas_Link,DEER,TURKEY,PHEASANT,WATERFOWL',
    agency: 'Iowa Department of Natural Resources',
    program: 'Public hunting area',
    cap: '400',
  },
  {
    id: 'mn-wma',
    kind: 'access',
    query: 'https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/bdry_dnr_wildlife_mgmt_areas_pub/FeatureServer/0/query',
    outFields: 'name,unit_name,gis_area_acres,managing_admin_office,nearest_town',
    agency: 'Minnesota Department of Natural Resources',
    program: 'Wildlife management area',
    cap: '400',
  },
  {
    id: 'wi-access',
    kind: 'access',
    query: 'https://dnrmaps.wi.gov/arcgis/rest/services/LF_DML/LF_DNR_MGD_PROP_WTM_Ext/MapServer/0/query',
    outFields: 'PROP_NAME,LOCAL_NAME_LABEL,ACRES,PUBLIC_ACCESS,RE_INFO_URL',
    agency: 'Wisconsin Department of Natural Resources',
    program: 'DNR managed land',
    cap: '400',
  },
  {
    id: 'il-hunt',
    kind: 'access',
    query: 'https://maps.dnr.illinois.gov/geoservices/rest/services/BaseLayers/MapServer/11/query',
    outFields: 'SITE_NAME,CLASSIFICATION,REGION,GIS_ACRES',
    where: "CLASSIFICATION IN ('SFWA','SHA','SCA','SF','State Fish and Wildlife Area')",
    agency: 'Illinois Department of Natural Resources',
    program: 'Public hunting site',
    cap: '400',
  },
  {
    id: 'in-wma',
    kind: 'access',
    query: 'https://gisdata.in.gov/server/rest/services/Hosted/ManagedLands_DNR_Open/FeatureServer/0/query',
    outFields: 'unitname,manager,access_,acres,subunit',
    where: "manager='DNR FISH AND WILDLIFE'",
    agency: 'Indiana Department of Natural Resources',
    program: 'Fish and wildlife area',
    cap: '400',
  },
  {
    id: 'oh-wma',
    kind: 'access',
    query: 'https://gis2.ohiodnr.gov/arcgis/rest/services/OIT_Services/ODNR_ODNR_Lands_Public_nolakes/FeatureServer/8/query',
    outFields: 'ALT_NAME,Name_Label,PROP_TYPE,SUM_CALC_ACRES,SHOW',
    where: "SHOW='YES'",
    agency: 'Ohio Department of Natural Resources',
    program: 'Wildlife area',
    cap: '400',
  },
  {
    id: 'mi-hunt',
    kind: 'access',
    query: 'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/DNRBoundariesParksHuntableLandsOPENDATA/FeatureServer/2/query',
    outFields: 'Facility,Acres,District,HuntTrap,HuntTrapRestrictions',
    agency: 'Michigan Department of Natural Resources',
    program: 'DNR hunting land',
    cap: '200',
  },
  {
    id: 'mo-wma',
    kind: 'access',
    query: 'https://gisblue.mdc.mo.gov/arcgis/rest/services/Discover_Nature/MDC_Administrative_Areas/FeatureServer/5/query',
    outFields: 'Area_Name,OFF_Name,County,Acreage,Public_Site,Display,Sum_Link,Map_Link',
    where: "Public_Site='Y' AND Display='Y'",
    agency: 'Missouri Department of Conservation',
    program: 'Conservation area',
    cap: '400',
  },
  {
    id: 'mn-rim',
    kind: 'access',
    query: 'https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_bwsr/bdry_bwsr_rim_cons_easements/FeatureServer/0/query',
    outFields: 'ease_num,ease_acres,swcd_name,ease_type,ease_cat,exp_status',
    agency: 'Minnesota Board of Water and Soil Resources',
    program: 'RIM conservation easement',
    cap: '400',
  },
  {
    id: 'ks-wiha',
    kind: 'access',
    query: 'https://services.kansasgis.org/arcgis15/rest/services/KDWP/WIHAAREAS_DASC_STAFF/MapServer/0/query',
    outFields: 'AREAID,ACRES,SPECIES1,SPECIES2,SPECIES3,CONTRACTNAME,COUNTY,CONTRACTSTATUS,CONTRACTTYPE,YEARCONTRACTENDS',
    where: `YEARCONTRACTENDS>=${new Date().getUTCFullYear()} AND CONTRACTSTATUS IN ('Active','Expiring','Signed Contract')`,
    agency: 'Kansas Department of Wildlife and Parks',
    program: 'Walk-in hunting',
    cap: '400',
  },
  {
    id: 'nd-plots',
    kind: 'access',
    query: 'https://services1.arcgis.com/GOcSXpzwBHyk2nog/arcgis/rest/services/NDGISHUB_PLOTS_Lands/FeatureServer/0/query',
    outFields: 'Unit_Name,County_Name,Program_Acres,Access_Acres,StartDate,EndDate,Status',
    where: "Status='Active'",
    agency: 'North Dakota Game and Fish Department',
    program: 'PLOTS access',
    cap: '400',
  },
  {
    id: 'nd-wma',
    kind: 'access',
    query: 'https://ndgishub.nd.gov/arcgis/rest/services/Applications/GNF_PLOTSGuide/MapServer/19/query',
    outFields: 'Unit_Name,Acres,COUNTY',
    agency: 'North Dakota Game and Fish Department',
    program: 'Wildlife management area',
    cap: '200',
  },
  {
    id: 'sd-gpa',
    kind: 'access',
    query: 'https://utility.arcgis.com/usrsvcs/servers/0a01764b6c3b4d13b9af23df1610214b/rest/services/OpenData/SouthDakota_GFPManagedLands/FeatureServer/0/query',
    outFields: 'AreaName,Division,ClassificationCode,CountyId',
    where: "Division='Wildlife' AND ClassificationCode='G'",
    agency: 'South Dakota Game, Fish and Parks',
    program: 'Game production area',
    cap: '400',
  },
  {
    id: 'ne-ofw',
    kind: 'access',
    query: 'https://services5.arcgis.com/IOshH1zLrIieqrNk/arcgis/rest/services/OFW_2026_2027_QA_Web_Map_View/FeatureServer/0/query',
    outFields: 'ContractNu,ProgramBou,County,ContractAcres,ContractLandAcres',
    agency: 'Nebraska Game and Parks Commission',
    program: 'Open Fields and Waters',
    cap: '400',
  },
  {
    id: 'tx-hunt',
    kind: 'access',
    query: 'https://tpwd.texas.gov/server/rest/services/Wildlife/TPWD_PublicHuntLocatorMap/MapServer/9/query',
    outFields: 'LocName,Acres,Active,Class,KMLDescrip',
    where: "Active='Yes' AND Class='Property Boundary'",
    agency: 'Texas Parks and Wildlife Department',
    program: 'Public hunting land',
    cap: '200',
  },
  {
    id: 'ok-wma',
    kind: 'access',
    query: 'https://services1.arcgis.com/jRf8jjFwxedITdFe/arcgis/rest/services/Public_WMA_Boundaries/FeatureServer/1/query',
    outFields: 'WMANAME,SHORTNAME,WMATYPE,ACRES,OWNERSHIP,REGION',
    agency: 'Oklahoma Department of Wildlife Conservation',
    program: 'Wildlife management area',
    cap: '200',
  },
  {
    id: 'tx-psf',
    kind: 'access',
    query: 'https://services1.arcgis.com/YWG34dhJxrbxQWdF/arcgis/rest/services/Permanent_School_Fund_Lands/FeatureServer/0/query',
    outFields: 'ControlNumber,County,Abstract,LandType,DeedAcres',
    agency: 'Texas General Land Office',
    program: 'Permanent School Fund land',
    cap: '800',
  },
  {
    id: 'nd-trust',
    kind: 'access',
    query: 'https://gis.dmr.nd.gov/dmrpublicservices/rest/services/State_Trust/FeatureServer/0/query',
    outFields: 'TRACT_ID,ACRES,COUNTY,TOWNSHIP,RANGE,SECTION',
    agency: 'North Dakota Department of Trust Lands',
    program: 'State trust land',
    cap: '800',
  },
  {
    id: 'sd-spl',
    kind: 'access',
    query: 'https://utility.arcgis.com/usrsvcs/servers/56823372753a4c678ae006b7b19c5a6e/rest/services/OpenData/SouthDakota_SchoolAndPublicLands/FeatureServer/0/query',
    outFields: 'OBJECTID,Acres,Type',
    agency: 'South Dakota Office of School and Public Lands',
    program: 'School and public land',
    cap: '800',
  },
  {
    id: 'ne-belf',
    kind: 'access',
    query: 'https://gis.ne.gov/Enterprise/rest/services/Board_of_Educational_Lands_and_Funds/FeatureServer/0/query',
    outFields: 'STR,Plat_ID',
    agency: 'Nebraska Board of Educational Lands and Funds',
    program: 'Educational trust land',
    cap: '800',
  },
  {
    id: 'fl-wma',
    kind: 'access',
    query: 'https://gis.myfwc.com/mapping/rest/services/Open_Data/Wildlife_Management_Areas_Florida/MapServer/1/query',
    outFields: 'NAME,TYPE,AREA_SQMI,WEBSITE',
    agency: 'Florida Fish and Wildlife Conservation Commission',
    program: 'Wildlife management area',
    cap: '200',
  },
  {
    id: 'ga-wma',
    kind: 'access',
    query: 'https://services6.arcgis.com/9QlSLDqa0P1cHLhu/arcgis/rest/services/WRD_WMA_Public/FeatureServer/14/query',
    outFields: 'PropName,Acres,Owner,WRD_managed',
    agency: 'Georgia Wildlife Resources Division',
    program: 'Wildlife management area',
    cap: '200',
  },
  {
    id: 'nc-gamelands',
    kind: 'access',
    query: 'https://services1.arcgis.com/YfqBAUM5nWR3yhGP/arcgis/rest/services/gamelands_general/FeatureServer/21/query',
    outFields: 'GML_HAB,SUM_ACRES,GameLandID',
    agency: 'North Carolina Wildlife Resources Commission',
    program: 'Game land',
    cap: '200',
  },
  {
    id: 'sc-lands',
    kind: 'access',
    query: 'https://services.arcgis.com/acgZYxoN5Oj8pDLa/arcgis/rest/services/DEV_-_SCDNR_Public_Lands_Viewer/FeatureServer/4/query',
    outFields: 'PropertyName,PropertyUse,PublicAccess,GIS_PropertyAcres,prop_page_url',
    where: "PublicAccess='Open'",
    agency: 'South Carolina Department of Natural Resources',
    program: 'Public land',
    cap: '200',
  },
  {
    id: 'va-wma',
    kind: 'access',
    query: 'https://services.dwr.virginia.gov/arcgis/rest/services/WMA_Editing/WMA_DWR_WMAs/MapServer/0/query',
    outFields: 'WMA_NAME,ACRES,URL',
    agency: 'Virginia Department of Wildlife Resources',
    program: 'Wildlife management area',
    cap: '200',
  },
  {
    id: 'tn-wma',
    kind: 'access',
    query: 'https://services3.arcgis.com/PWXNAH2YKmZY7lBq/arcgis/rest/services/Hunting_Allowed/FeatureServer/0/query',
    outFields: 'NAME,MANAGEMENT,ACRES,HUNT',
    agency: 'Tennessee Wildlife Resources Agency',
    program: 'Hunting land',
    cap: '200',
  },
  {
    id: 'ar-wma',
    kind: 'access',
    query: 'https://gisec2.agfc.com/arcgis/rest/services/GIS/WMAs/MapServer/0/query',
    outFields: 'fname,flabel,wma',
    agency: 'Arkansas Game and Fish Commission',
    program: 'Wildlife management area',
    cap: '200',
  },
  {
    id: 'al-wma',
    kind: 'access',
    query: 'https://conservationgis.alabama.gov/adcnrweb/rest/services/WildlifeManagementAreas/MapServer/0/query',
    outFields: 'Name,Acres,Link,MapYear',
    agency: 'Alabama Department of Conservation and Natural Resources',
    program: 'Wildlife management area',
    cap: '200',
  },
  {
    id: 'fl-conservation',
    kind: 'access',
    query: 'https://geoweb.sfwmd.gov/agsext2/rest/services/FloridaNaturalAreasInventory/FNAI_Conservation_Lands/FeatureServer/5/query',
    outFields: 'MANAME,MATYPE,MANAGING_A,TOTALCRES,COUNTY',
    agency: 'Florida Natural Areas Inventory',
    program: 'Conservation land',
    cap: '400',
  },
]

const MANAGER_LABEL: Record<string, string> = {
  BLM: 'BLM',
  USFS: 'U.S. Forest Service',
  FS: 'U.S. Forest Service',
  ST: 'State',
  STATE: 'State',
  PVT: 'Private',
  PRI: 'Private',
  NPS: 'National Park Service',
  FWS: 'U.S. Fish and Wildlife Service',
  USFW: 'U.S. Fish and Wildlife Service',
  BOR: 'Bureau of Reclamation',
  USBR: 'Bureau of Reclamation',
  BIA: 'Bureau of Indian Affairs',
  DOD: 'Department of Defense',
  DOE: 'Department of Energy',
  LOC: 'Local government',
  UNK: 'Unknown',
}

const byId = new Map(SERVICES.map(service => [service.id, service]))

/** Property MapLibre promotes to the feature id. Hover state needs one id per polygon. */
export const ACCESS_ID_PROP = 'fid'

export function huntGeoJsonPromoteId(sourceLayer: string | null | undefined): string | undefined {
  if (sourceLayer === 'hunt' || sourceLayer === 'access') return ACCESS_ID_PROP
  return undefined
}

/** A feature id safe to pass to setFeatureState. A missing id would highlight every feature. */
export function accessFeatureId(id: unknown): string | number | null {
  if (typeof id === 'number') return Number.isFinite(id) ? id : null
  if (typeof id === 'string' && id.trim()) return id
  return null
}

export function accessFid(record: AccessRecord, index: number): string {
  return `${index + 1}:${record.unit}:${record.label}:${record.name}`
}

export function isAccessSource(sourceLayer: string | null | undefined): boolean {
  return sourceLayer === 'hunt' || sourceLayer === 'access' || sourceLayer === 'manager'
}

export function polygonsInView(kind: 'hunt' | 'access', zoom: number, spanDeg: number): boolean {
  if (!Number.isFinite(zoom) || !Number.isFinite(spanDeg) || spanDeg <= 0) return false
  if (kind === 'hunt') return zoom >= HUNT_MIN_ZOOM && spanDeg <= HUNT_MAX_SPAN
  return zoom >= ACCESS_MIN_ZOOM && spanDeg <= ACCESS_MAX_SPAN
}

/** Generalize boundaries in degrees. Full agency geometry is too heavy for a view query. */
export function outlineOffsetDegrees(zoom: number): number {
  if (!Number.isFinite(zoom)) return 0.02
  if (zoom >= 12) return 0.001
  if (zoom >= 10) return 0.002
  if (zoom >= 8) return 0.006
  return 0.02
}

export function safeHttpsUrl(value: unknown): string {
  if (value == null) return ''
  const text = String(value).trim()
  if (!text || /\s/.test(text) || text.length > 500) return ''
  try {
    const url = new URL(text)
    if (url.protocol !== 'https:') return ''
    return url.toString()
  } catch {
    return ''
  }
}

/** First https URL in a published field. Some services wrap the link in an anchor. */
export function firstHttpsUrl(value: unknown): string {
  if (value == null) return ''
  const direct = safeHttpsUrl(value)
  if (direct) return direct
  const match = String(value).match(/https:\/\/[^\s"'<>]+/i)
  if (!match) return ''
  return safeHttpsUrl(match[0].replace(/&amp;/g, '&').replace(/["']+$/, ''))
}

/** Agency pages sometimes publish http. Keep the same host and path on https. */
export function publishedHttpsUrl(value: unknown): string {
  const https = firstHttpsUrl(value)
  if (https) return https
  const raw = value == null ? '' : String(value).trim()
  if (!raw.toLowerCase().startsWith('http://')) return ''
  return safeHttpsUrl(`https://${raw.slice(7)}`)
}

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).trim()
  if (!raw || raw.toLowerCase() === 'null') return ''
  return raw
}

function unitCode(value: unknown): string {
  const raw = text(value)
  return raw.replace(/^0+(?=\d)/, '')
}

function placeName(value: unknown): string {
  const raw = text(value)
  if (raw.length > 2 && raw === raw.toUpperCase() && /[A-Z]/.test(raw)) {
    return raw.toLowerCase().replace(/(^|[\s/])([a-z])/g, (_all, sep: string, char: string) => sep + char.toUpperCase())
  }
  return raw
}

function acresLabel(value: unknown): string {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return ''
  return String(Math.round(number)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function blank(service: ServiceDef, patch: Partial<AccessRecord>): AccessRecord {
  return {
    unit: '',
    name: '',
    label: '',
    agency: service.agency,
    program: service.program,
    manager: '',
    href: '',
    acres: '',
    note: '',
    noteLabel: '',
    ...patch,
  }
}

export function managerLabel(code: unknown): string {
  const key = text(code).toUpperCase()
  if (!key) return ''
  return MANAGER_LABEL[key] || key
}

function recordFromAttributes(service: ServiceDef, attrs: Record<string, unknown>): AccessRecord | null {
  if (service.id === 'id-gmu') {
    const unit = unitCode(attrs.NAME)
    if (!unit) return null
    const zone = text(attrs.Elk_Zone)
    return blank(service, {
      unit,
      label: unit,
      note: zone,
      noteLabel: zone ? 'Elk zone' : '',
      href: firstHttpsUrl(attrs.regular_deer_url) || firstHttpsUrl(attrs.elkZone_url_1) || firstHttpsUrl(attrs.gmu_wtd_url),
    })
  }
  if (service.id === 'co-gmu') {
    const unit = unitCode(attrs.GMUID)
    if (!unit) return null
    return blank(service, { unit, label: unit, name: placeName(attrs.COUNTY) })
  }
  if (service.id === 'mt-hunt') {
    const unit = unitCode(attrs.DISTRICT)
    if (!unit) return null
    const year = text(attrs.REGYEAR)
    return blank(service, {
      unit,
      label: unit,
      note: year ? `${year} season` : '',
      noteLabel: year ? 'Season' : '',
      href: safeHttpsUrl(attrs.DEERWEBPAGE) || safeHttpsUrl(attrs.ELKWEBPAGE) || safeHttpsUrl(attrs.MAPLINK),
    })
  }
  if (service.id === 'ut-gmu') {
    const unit = text(attrs.Unit_ID)
    const name = text(attrs.Boundary_Name)
    if (!unit && !name) return null
    return blank(service, { unit, name, label: unit || name })
  }
  if (service.id === 'wa-gmu') {
    const unit = unitCode(attrs.GMU_Num)
    const name = placeName(attrs.GMU_Name)
    if (!unit && !name) return null
    const region = text(attrs.WDFWReg_Num)
    return blank(service, {
      unit,
      name,
      label: unit || name,
      note: region ? `Region ${region}` : '',
      noteLabel: region ? 'Region' : '',
    })
  }
  if (service.id === 'id-access') {
    if (text(attrs.ACTIVE) === 'N') return null
    const name = text(attrs.NAME) || text(attrs.GeneralArea)
    if (!name) return null
    return blank(service, { name, label: name, acres: acresLabel(attrs.Acreage) })
  }
  if (service.id === 'co-trust') {
    const name = text(attrs.PropName)
    if (!name) return null
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      href: safeHttpsUrl(attrs.CPW_URL),
    })
  }
  if (service.id === 'mt-block') {
    const name = text(attrs.BMANAME)
    const unit = unitCode(attrs.BMANUM)
    if (!name && !unit) return null
    const kind = Number(attrs.PTYPE)
    const permission = kind === 1
      ? 'Hunter requests permission'
      : kind === 2
        ? 'Landowner or FWP gives permission'
        : ''
    return blank(service, {
      unit,
      name: name || `Block ${unit}`,
      label: name || unit,
      href: safeHttpsUrl(attrs.PDFMAP) || safeHttpsUrl(attrs.ACCESSINFO),
      note: permission,
      noteLabel: permission ? 'Permission' : '',
    })
  }
  if (service.id === 'or-wmu') {
    const unit = unitCode(attrs.UNIT_NUM)
    const name = placeName(attrs.UNIT_NAME)
    if (!unit && !name) return null
    return blank(service, { unit, name, label: unit || name, acres: acresLabel(attrs.Acres) })
  }
  if (service.id === 'nv-hunt') {
    const name = text(attrs.display_name)
    if (!name) return null
    const open = text(attrs.is_open).toLowerCase()
    const closed = open === 'false' || open === '0'
    return blank(service, {
      unit: name,
      label: name,
      note: closed ? 'Closed' : '',
      noteLabel: closed ? 'Status' : '',
    })
  }
  if (service.id === 'wy-elk') {
    const unit = text(attrs.HUNTAREA)
    const name = text(attrs.HUNTNAME) || text(attrs.HERDNAME)
    if (!unit && !name) return null
    const herd = text(attrs.HERDNAME)
    const note = herd && herd !== name ? herd : ''
    return blank(service, { unit, name, label: unit || name, note, noteLabel: note ? 'Herd' : '' })
  }
  if (service.id === 'az-gmu') {
    const unit = text(attrs.GMUNAME)
    if (!unit) return null
    const region = text(attrs.REG_NAME)
    const href = firstHttpsUrl(String(attrs.AGFDLink || '').replace(/http:\/\//ig, 'https://'))
    return blank(service, {
      unit,
      name: region,
      label: unit,
      acres: acresLabel(attrs.ACRES),
      href,
      note: text(attrs.HUNT),
      noteLabel: text(attrs.HUNT) ? 'Species' : '',
    })
  }
  if (service.id === 'nm-gmu') {
    const unit = unitCode(attrs.GMU)
    if (!unit) return null
    const bear = text(attrs.BearZone)
    return blank(service, {
      unit,
      label: unit,
      acres: acresLabel(attrs.ACRES),
      href: safeHttpsUrl(attrs.GMU_PDF) || firstHttpsUrl(attrs.HUNT_INFO),
      note: bear && bear !== '0' ? `Bear zone ${bear}` : '',
      noteLabel: bear && bear !== '0' ? 'Bear zone' : '',
    })
  }
  if (service.id === 'nm-trust') {
    const township = text(attrs.Township)
    const range = text(attrs.Range)
    const section = text(attrs.Section)
    const name = [township, range, section].filter(Boolean).join(' ')
    if (!name) return null
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.SUM_ParcelAcreageSurf),
    })
  }
  if (service.id === 'nm-access') {
    if (text(attrs.Status) && text(attrs.Status) !== 'Open') return null
    const structure = text(attrs.Structure) || 'Access'
    const mode = text(attrs.Mode)
    const name = mode ? `${structure}, ${mode}` : structure
    return blank(service, {
      unit: text(attrs.ID),
      name,
      label: name,
      note: mode,
      noteLabel: mode ? 'Mode' : '',
    })
  }
  if (service.id === 'or-access') {
    const name = text(attrs.Full_name) || text(attrs.NAME)
    if (!name) return null
    return blank(service, { name, label: name, acres: acresLabel(attrs.Acres) })
  }
  if (service.id === 'or-wildlife') {
    const name = text(attrs.AreaName)
    if (!name) return null
    const tract = text(attrs.TractName)
    const note = tract && tract !== name ? tract : ''
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.GIS_acres),
      note,
      noteLabel: note ? 'Tract' : '',
    })
  }
  if (service.id === 'wy-walkin') {
    const name = text(attrs.WIH_Name) || text(attrs.Label)
    if (!name) return null
    const species = text(attrs.Species)
    const dates = text(attrs.AccessDates)
    const note = [species, dates].filter(Boolean).join(', ')
    return blank(service, {
      unit: text(attrs.WIA_NO),
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      note,
      noteLabel: note ? 'Season' : '',
    })
  }
  if (service.id === 'wy-hma') {
    const name = text(attrs.HMA_NAME) || text(attrs.Label)
    if (!name) return null
    const species = text(attrs.Species)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      note: species,
      noteLabel: species ? 'Species' : '',
    })
  }
  if (service.id === 'wy-paa') {
    const name = text(attrs.PAA_Name)
    if (!name) return null
    return blank(service, { name, label: name, acres: acresLabel(attrs.Acres) })
  }
  if (service.id === 'wy-wif') {
    const name = text(attrs.WIF_Name) || text(attrs.Label)
    if (!name) return null
    const water = text(attrs.WaterName)
    return blank(service, {
      unit: text(attrs.WIA_NO),
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      note: water,
      noteLabel: water ? 'Water' : '',
    })
  }
  if (service.id === 'nv-wma') {
    const name = text(attrs.WMA_NAME)
    if (!name) return null
    const status = text(attrs.STATUS)
    if (status === 'Pending' || status === 'Unknown') return null
    return blank(service, {
      unit: text(attrs.WMA_CODE),
      name,
      label: name,
      acres: acresLabel(attrs.GISACRES),
      note: status,
      noteLabel: status ? 'Status' : '',
    })
  }
  if (service.id === 'co-walkin') {
    const cover = text(attrs.COVER)
    const close = text(attrs.CLOSEDATE)
    const big = text(attrs.BigGame).toUpperCase() === 'Y' ? 'Big game' : ''
    const note = [cover, close, big].filter(Boolean).join(', ')
    return blank(service, {
      name: 'Walk-in access',
      label: 'Walk-in access',
      href: safeHttpsUrl(attrs.URL),
      note,
      noteLabel: note ? 'Season' : '',
    })
  }
  if (service.id === 'co-swa') {
    if (text(attrs.PropType) && text(attrs.PropType) !== 'SWA') return null
    const name = text(attrs.PropName)
    if (!name) return null
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      href: safeHttpsUrl(attrs.CPW_URL),
    })
  }
  if (service.id === 'mt-fas') {
    const name = text(attrs.NAME)
    if (!name) return null
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.ACRES),
      href: safeHttpsUrl(attrs.WEB_PAGE) || safeHttpsUrl(attrs.PDFMAP),
    })
  }
  if (service.id === 'id-fish') {
    if (text(attrs.status) && text(attrs.status) !== 'Active') return null
    const name = text(attrs.site_name)
    if (!name) return null
    const use = text(attrs.fishing_boating)
    const county = text(attrs.county)
    const note = [use, county ? `${county} County` : ''].filter(Boolean).join(', ')
    return blank(service, {
      name,
      label: name,
      note,
      noteLabel: note ? 'Site' : '',
    })
  }
  if (service.id === 'ut-wma') {
    const name = text(attrs.Property_N)
    if (!name) return null
    return blank(service, { name, label: name, acres: acresLabel(attrs.SUM_Area_ACRES) })
  }
  if (service.id === 'az-wma') {
    const kind = text(attrs.PropertyType)
    if (kind && kind !== 'WA' && kind !== 'Wildlife Area') return null
    const name = text(attrs.MasterName)
    if (!name) return null
    const hunting = text(attrs.hunting)
    return blank(service, {
      name,
      label: name,
      href: safeHttpsUrl(attrs.Map_URL),
      note: hunting,
      noteLabel: hunting ? 'Hunting' : '',
    })
  }
  if (service.id === 'az-trust') {
    const pid = text(attrs.id) || text(attrs.parcelnumber)
    if (!pid) return null
    const legal = text(attrs.legaldescription)
    const status = text(attrs.openstatus)
    const note = [legal && legal !== 'ALL' ? legal : '', status === 'Y' ? 'Open status Y' : ''].filter(Boolean).join(', ')
    return blank(service, {
      unit: pid,
      name: `Trust parcel ${pid}`,
      label: pid,
      acres: acresLabel(attrs.acres),
      note,
      noteLabel: note ? 'Parcel' : '',
    })
  }
  if (service.id === 'wa-access') {
    if (text(attrs.HuntFeatureType) && text(attrs.HuntFeatureType) !== '2') return null
    const name = text(attrs.PLHOName)
    if (!name) return null
    const program = text(attrs.ProjectTypeName)
    const gmu = unitCode(attrs.GMUName)
    return blank(service, {
      name,
      label: name,
      unit: gmu,
      program: program || service.program,
      note: program,
      noteLabel: program ? 'Program' : '',
    })
  }
  if (service.id === 'wa-wla') {
    const name = text(attrs.WLA_Name) || text(attrs.WLAU_Name)
    if (!name) return null
    const access = text(attrs.AccessTypeIDDesc)
    return blank(service, {
      name,
      label: name,
      note: access,
      noteLabel: access ? 'Access' : '',
    })
  }
  if (service.id === 'ca-deer') {
    const unit = text(attrs.Zone_Nam) || text(attrs.ZONE_LTR)
    if (!unit) return null
    const zone = text(attrs.ZONE_LTR)
    const miles = Number(attrs.sqmi)
    const acres = Number.isFinite(miles) && miles > 0 ? acresLabel(miles * 640) : ''
    return blank(service, {
      unit,
      name: zone && zone !== unit ? `Zone ${zone}` : '',
      label: unit,
      acres,
      href: 'https://wildlife.ca.gov/Hunting/Deer',
    })
  }
  if (service.id === 'ca-wildlife' || service.id === 'ca-reserve' || service.id === 'ca-access') {
    const name = text(attrs.PROP_NAME)
    if (!name) return null
    const access = text(attrs.ACCESS)
    return blank(service, {
      name,
      label: name,
      href: safeHttpsUrl(attrs.LINK) || 'https://wildlife.ca.gov/Lands',
      note: access,
      noteLabel: access ? 'Access' : '',
    })
  }
  if (service.id === 'wa-dnr') {
    const name = text(attrs.PARCEL_NM) || text(attrs.PARCEL_LABEL_NM) || text(attrs.SURFACE_TRUST_NM)
    if (!name) return null
    const trust = text(attrs.SURFACE_TRUST_NM)
    const county = text(attrs.COUNTY_NM)
    const note = [trust && trust !== name ? trust : '', county].filter(Boolean).join(', ')
    return blank(service, {
      name,
      label: name,
      note,
      noteLabel: note ? 'Trust' : '',
    })
  }
  if (service.id === 'blm-access') {
    if (text(attrs.ACS_RGHTS_TYPE) && text(attrs.ACS_RGHTS_TYPE) !== 'Public') return null
    if (text(attrs.PRPRTY_INTRST_TYPE) && text(attrs.PRPRTY_INTRST_TYPE) !== 'Access Easement') return null
    const name = text(attrs.GEO_NAME) || 'Public access easement'
    const use = text(attrs.LEGAL_USE_TYPE)
    return blank(service, {
      name,
      label: name,
      note: use,
      noteLabel: use ? 'Use' : '',
    })
  }
  if (service.id === 'blm-sma') {
    const manager = managerLabel(attrs.ADMIN_AGENCY_CODE)
    if (!manager) return null
    const name = text(attrs.ADMIN_UNIT_NAME)
    return blank(service, { manager, name, label: manager })
  }
  if (service.id === 'ia-hunt') {
    const name = text(attrs.AREA_NAME)
    if (!name) return null
    const county = text(attrs.County)
    const manage = text(attrs.MANAGE)
    const note = [manage, county ? `${county} County` : ''].filter(Boolean).join(', ')
    const atlas = text(attrs.Hunt_Atlas_Link).replace('https://test-8.iowadnr.gov/', 'https://programs.iowadnr.gov/')
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      href: safeHttpsUrl(attrs.Atlas_Link) || safeHttpsUrl(atlas),
      note,
      noteLabel: note ? 'Manager' : '',
    })
  }
  if (service.id === 'mn-wma') {
    const name = text(attrs.name) || text(attrs.unit_name)
    if (!name) return null
    const office = text(attrs.managing_admin_office)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.gis_area_acres),
      note: office,
      noteLabel: office ? 'Office' : '',
    })
  }
  if (service.id === 'wi-access') {
    const name = text(attrs.PROP_NAME) || text(attrs.LOCAL_NAME_LABEL)
    if (!name) return null
    const access = text(attrs.PUBLIC_ACCESS)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.ACRES),
      href: safeHttpsUrl(attrs.RE_INFO_URL),
      note: access,
      noteLabel: access ? 'Access' : '',
    })
  }
  if (service.id === 'il-hunt') {
    const name = text(attrs.SITE_NAME)
    if (!name) return null
    const kind = text(attrs.CLASSIFICATION)
    const region = text(attrs.REGION)
    const note = [kind, region ? `Region ${region}` : ''].filter(Boolean).join(', ')
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.GIS_ACRES),
      note,
      noteLabel: note ? 'Site' : '',
    })
  }
  if (service.id === 'in-wma') {
    if (text(attrs.manager) && text(attrs.manager) !== 'DNR FISH AND WILDLIFE') return null
    const name = text(attrs.unitname)
    if (!name) return null
    const access = text(attrs.access_)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.acres),
      note: access,
      noteLabel: access ? 'Access' : '',
    })
  }
  if (service.id === 'oh-wma') {
    if (text(attrs.SHOW) && text(attrs.SHOW) !== 'YES') return null
    const name = text(attrs.Name_Label) || text(attrs.ALT_NAME)
    if (!name) return null
    const kind = text(attrs.PROP_TYPE)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.SUM_CALC_ACRES),
      note: kind,
      noteLabel: kind ? 'Type' : '',
    })
  }
  if (service.id === 'mi-hunt') {
    const name = text(attrs.Facility)
    if (!name) return null
    const hunt = text(attrs.HuntTrap)
    const district = text(attrs.District)
    const note = [hunt, district].filter(Boolean).join(', ')
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      note,
      noteLabel: note ? 'Hunting' : '',
    })
  }
  if (service.id === 'mo-wma') {
    if (text(attrs.Public_Site) && text(attrs.Public_Site) !== 'Y') return null
    if (text(attrs.Display) && text(attrs.Display) !== 'Y') return null
    const name = text(attrs.OFF_Name) || text(attrs.Area_Name)
    if (!name) return null
    const county = text(attrs.County)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acreage),
      href: safeHttpsUrl(attrs.Sum_Link) || safeHttpsUrl(attrs.Map_Link),
      note: county,
      noteLabel: county ? 'County' : '',
    })
  }
  if (service.id === 'mn-rim') {
    const unit = text(attrs.ease_num)
    const county = text(attrs.swcd_name)
    const name = unit ? `RIM ${unit}` : (county ? `${county} RIM easement` : '')
    if (!name) return null
    const kind = text(attrs.ease_type) || text(attrs.ease_cat)
    return blank(service, {
      unit,
      name,
      label: name,
      acres: acresLabel(attrs.ease_acres),
      note: [kind, county].filter(Boolean).join(', '),
      noteLabel: kind || county ? 'Easement' : '',
    })
  }
  if (service.id === 'ks-wiha') {
    const unit = text(attrs.AREAID)
    if (!unit) return null
    const county = placeName(attrs.COUNTY)
    const species = [attrs.SPECIES1, attrs.SPECIES2, attrs.SPECIES3].map(text).filter(Boolean).join(', ')
    const season = text(attrs.CONTRACTTYPE)
    const note = [species, season].filter(Boolean).join(', ')
    return blank(service, {
      unit,
      name: county ? `${county} County` : `WIHA ${unit}`,
      label: county ? `${county} ${unit}` : unit,
      acres: acresLabel(attrs.ACRES),
      note,
      noteLabel: note ? 'Season' : '',
    })
  }
  if (service.id === 'nd-plots') {
    if (text(attrs.Status) && text(attrs.Status) !== 'Active') return null
    const county = placeName(attrs.County_Name)
    const name = text(attrs.Unit_Name) || 'PLOTS'
    const acres = acresLabel(attrs.Access_Acres) || acresLabel(attrs.Program_Acres)
    const start = text(attrs.StartDate).slice(0, 10)
    const end = text(attrs.EndDate).slice(0, 10)
    const note = [county ? `${county} County` : '', start && end ? `${start} to ${end}` : ''].filter(Boolean).join(', ')
    return blank(service, {
      name: county ? `${name}, ${county}` : name,
      label: county ? `${name} ${county}` : name,
      acres,
      note,
      noteLabel: note ? 'Access' : '',
    })
  }
  if (service.id === 'nd-wma') {
    const name = text(attrs.Unit_Name)
    if (!name) return null
    const county = placeName(attrs.COUNTY)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      note: county ? `${county} County` : '',
      noteLabel: county ? 'County' : '',
    })
  }
  if (service.id === 'sd-gpa') {
    if (text(attrs.Division) && text(attrs.Division) !== 'Wildlife') return null
    if (text(attrs.ClassificationCode) && text(attrs.ClassificationCode) !== 'G') return null
    const name = text(attrs.AreaName)
    if (!name) return null
    return blank(service, { name, label: name })
  }
  if (service.id === 'ne-ofw') {
    const unit = text(attrs.ContractNu)
    if (!unit) return null
    const county = placeName(attrs.County)
    const program = text(attrs.ProgramBou)
    return blank(service, {
      unit,
      name: county ? `${county} County` : `Contract ${unit}`,
      label: county ? `${county} ${unit}` : unit,
      acres: acresLabel(attrs.ContractLandAcres) || acresLabel(attrs.ContractAcres),
      note: program,
      noteLabel: program ? 'Program' : '',
    })
  }
  if (service.id === 'tx-hunt') {
    if (text(attrs.Active) && text(attrs.Active) !== 'Yes') return null
    if (text(attrs.Class) && text(attrs.Class) !== 'Property Boundary') return null
    const name = text(attrs.LocName)
    if (!name) return null
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      href: firstHttpsUrl(String(attrs.KMLDescrip || '').replace(/http:\/\//ig, 'https://')),
    })
  }
  if (service.id === 'ok-wma') {
    const name = text(attrs.WMANAME) || text(attrs.SHORTNAME)
    if (!name) return null
    const region = text(attrs.REGION)
    return blank(service, {
      name,
      label: text(attrs.SHORTNAME) || name,
      acres: acresLabel(attrs.ACRES),
      note: region,
      noteLabel: region ? 'Region' : '',
    })
  }
  if (service.id === 'tx-psf') {
    const unit = text(attrs.ControlNumber)
    if (!unit) return null
    const county = placeName(attrs.County)
    const abstract = text(attrs.Abstract)
    return blank(service, {
      unit,
      name: county ? `${county} County` : unit,
      label: unit,
      acres: acresLabel(attrs.DeedAcres),
      note: abstract ? `Abstract ${abstract}` : '',
      noteLabel: abstract ? 'Abstract' : '',
    })
  }
  if (service.id === 'nd-trust') {
    const unit = text(attrs.TRACT_ID)
    if (!unit) return null
    const county = placeName(attrs.COUNTY)
    const legal = [text(attrs.SECTION), text(attrs.TOWNSHIP), text(attrs.RANGE)].filter(Boolean).join('-')
    return blank(service, {
      unit,
      name: county ? `${county} County` : `Tract ${unit}`,
      label: unit,
      acres: acresLabel(attrs.ACRES),
      note: legal,
      noteLabel: legal ? 'Section' : '',
    })
  }
  if (service.id === 'sd-spl') {
    const unit = text(attrs.OBJECTID)
    if (!unit) return null
    return blank(service, {
      unit,
      name: `School and public land ${unit}`,
      label: unit,
      acres: acresLabel(attrs.Acres),
    })
  }
  if (service.id === 'ne-belf') {
    const plat = text(attrs.Plat_ID)
    const str = text(attrs.STR)
    if (!plat && !str) return null
    return blank(service, {
      unit: str,
      name: plat || str,
      label: plat || str,
    })
  }
  if (service.id === 'fl-wma') {
    const name = text(attrs.NAME)
    if (!name) return null
    const sqmi = Number(attrs.AREA_SQMI)
    const acres = Number.isFinite(sqmi) && sqmi > 0 ? sqmi * 640 : ''
    const kind = text(attrs.TYPE)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(acres),
      href: publishedHttpsUrl(attrs.WEBSITE),
      note: kind,
      noteLabel: kind ? 'Type' : '',
    })
  }
  if (service.id === 'ga-wma') {
    const name = text(attrs.PropName)
    if (!name) return null
    const owner = text(attrs.Owner)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      manager: owner,
      note: owner,
      noteLabel: owner ? 'Owner' : '',
    })
  }
  if (service.id === 'nc-gamelands') {
    const name = text(attrs.GML_HAB)
    if (!name) return null
    return blank(service, {
      unit: text(attrs.GameLandID),
      name,
      label: name,
      acres: acresLabel(attrs.SUM_ACRES),
    })
  }
  if (service.id === 'sc-lands') {
    if (text(attrs.PublicAccess) && text(attrs.PublicAccess) !== 'Open') return null
    const name = text(attrs.PropertyName)
    if (!name) return null
    const use = text(attrs.PropertyUse)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.GIS_PropertyAcres),
      href: publishedHttpsUrl(attrs.prop_page_url),
      note: use,
      noteLabel: use ? 'Use' : '',
    })
  }
  if (service.id === 'va-wma') {
    const name = text(attrs.WMA_NAME)
    if (!name) return null
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.ACRES),
      href: publishedHttpsUrl(attrs.URL),
    })
  }
  if (service.id === 'tn-wma') {
    const name = text(attrs.NAME)
    if (!name) return null
    const manager = text(attrs.MANAGEMENT)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.ACRES),
      manager,
      note: manager,
      noteLabel: manager ? 'Manager' : '',
    })
  }
  if (service.id === 'ar-wma') {
    const name = text(attrs.fname) || text(attrs.wma) || text(attrs.flabel)
    if (!name) return null
    return blank(service, { name, label: name })
  }
  if (service.id === 'al-wma') {
    const name = text(attrs.Name)
    if (!name) return null
    const year = text(attrs.MapYear)
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.Acres),
      href: publishedHttpsUrl(attrs.Link),
      note: year,
      noteLabel: year ? 'Map year' : '',
    })
  }
  if (service.id === 'fl-conservation') {
    const name = text(attrs.MANAME)
    if (!name) return null
    const manager = text(attrs.MANAGING_A)
    const county = text(attrs.COUNTY)
    const note = [manager, county].filter(Boolean).join(', ')
    return blank(service, {
      name,
      label: name,
      acres: acresLabel(attrs.TOTALCRES),
      manager,
      note,
      noteLabel: note ? 'Manager' : '',
    })
  }
  return null
}

function queryParams(service: ServiceDef, geometry: string, geometryType: 'esriGeometryPoint' | 'esriGeometryEnvelope', offset?: number): string {
  const params = new URLSearchParams({
    geometry,
    geometryType,
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: service.outFields,
    returnGeometry: geometryType === 'esriGeometryPoint' ? 'false' : 'true',
    outSR: '4326',
    returnZ: 'false',
    returnM: 'false',
    resultRecordCount: geometryType === 'esriGeometryPoint' ? '5' : service.cap,
    f: 'json',
  })
  if (service.where) params.set('where', service.where)
  if (offset != null) params.set('maxAllowableOffset', String(offset))
  return `${service.query}?${params.toString()}`
}

export function pointQueryUrl(id: string, lng: number, lat: number): string | null {
  const service = byId.get(id)
  if (!service || !Number.isFinite(lng) || !Number.isFinite(lat)) return null
  return queryParams(service, `${lng},${lat}`, 'esriGeometryPoint')
}

export function viewQueryUrl(
  id: string,
  west: number,
  south: number,
  east: number,
  north: number,
  offsetDegrees: number,
): string | null {
  const service = byId.get(id)
  if (!service || service.kind === 'manager') return null
  if (![west, south, east, north, offsetDegrees].every(Number.isFinite)) return null
  return queryParams(service, `${west},${south},${east},${north}`, 'esriGeometryEnvelope', offsetDegrees)
}

interface EsriFeature {
  attributes?: Record<string, unknown>
  geometry?: { rings?: number[][][]; paths?: number[][][]; x?: number; y?: number }
}

function asFeatures(payload: unknown): EsriFeature[] {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as EsriFeature[] : []
}

export function recordFromPayload(id: string, payload: unknown): AccessRecord | null {
  const service = byId.get(id)
  if (!service) return null
  for (const feature of asFeatures(payload)) {
    const record = recordFromAttributes(service, feature.attributes || {})
    if (record) return record
  }
  return null
}

function round5(value: number): number {
  return Math.round(value * 1e5) / 1e5
}

function cleanRing(ring: number[][]): [number, number][] {
  const line: [number, number][] = []
  for (const pair of ring) {
    if (!pair || pair.length < 2 || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue
    const next: [number, number] = [round5(pair[0]), round5(pair[1])]
    const prev = line.at(-1)
    if (prev && prev[0] === next[0] && prev[1] === next[1]) continue
    line.push(next)
  }
  if (line.length >= 3) {
    const first = line[0]
    const last = line[line.length - 1]
    if (first[0] !== last[0] || first[1] !== last[1]) line.push([first[0], first[1]])
  }
  return line.length >= 4 ? line : []
}

function signedArea(ring: [number, number][]): number {
  let sum = 0
  for (let i = 0; i < ring.length - 1; i += 1) {
    const a = ring[i]
    const b = ring[i + 1]
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return sum / 2
}

function ringInterior(ring: [number, number][]): [number, number] {
  let lon = 0
  let lat = 0
  const count = Math.max(1, ring.length - 1)
  for (let i = 0; i < count; i += 1) {
    lon += ring[i][0]
    lat += ring[i][1]
  }
  return [lon / count, lat / count]
}

function ringContains(lon: number, lat: number, ring: [number, number][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

/** Esri exterior rings are clockwise (negative area in longitude/latitude). */
export function geometryFromRings(rings: number[][][] | undefined): GeoJSON.Polygon | GeoJSON.MultiPolygon | null {
  const cleaned = (rings || []).map(cleanRing).filter(ring => ring.length >= 4)
  if (!cleaned.length) return null
  const outers: [number, number][][] = []
  const holes: [number, number][][] = []
  for (const ring of cleaned) {
    if (signedArea(ring) < 0) outers.push(ring)
    else holes.push(ring)
  }
  const shells = outers.length ? outers : cleaned
  const extras = outers.length ? holes : []
  const polygons: [number, number][][][] = shells.map(outer => [outer])
  for (const hole of extras) {
    const sample = ringInterior(hole)
    const host = polygons.findIndex(poly => ringContains(sample[0], sample[1], poly[0]))
    if (host >= 0) polygons[host].push(hole)
    else polygons.push([hole])
  }
  if (polygons.length === 1) return { type: 'Polygon', coordinates: polygons[0] }
  return { type: 'MultiPolygon', coordinates: polygons }
}

function cleanPath(path: number[][]): [number, number][] {
  const line: [number, number][] = []
  for (const pair of path) {
    if (!pair || pair.length < 2 || !Number.isFinite(pair[0]) || !Number.isFinite(pair[1])) continue
    const next: [number, number] = [round5(pair[0]), round5(pair[1])]
    const prev = line.at(-1)
    if (prev && prev[0] === next[0] && prev[1] === next[1]) continue
    line.push(next)
  }
  return line.length >= 2 ? line : []
}

/** Esri polyline paths. Access easements are published as lines. */
export function geometryFromPaths(paths: number[][][] | undefined): GeoJSON.LineString | GeoJSON.MultiLineString | null {
  const cleaned = (paths || []).map(cleanPath).filter(path => path.length >= 2)
  if (!cleaned.length) return null
  if (cleaned.length === 1) return { type: 'LineString', coordinates: cleaned[0] }
  return { type: 'MultiLineString', coordinates: cleaned }
}

/** Esri point. Fishing access sites are published as points. */
export function geometryFromPoint(x: unknown, y: unknown): GeoJSON.Point | null {
  const lon = Number(x)
  const lat = Number(y)
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
  if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return null
  return { type: 'Point', coordinates: [round5(lon), round5(lat)] }
}

export function featuresFromEsri(id: string, payload: unknown): GeoJSON.FeatureCollection {
  const service = byId.get(id)
  const features: GeoJSON.Feature[] = []
  if (!service) return { type: 'FeatureCollection', features }
  let index = 0
  for (const feature of asFeatures(payload)) {
    const record = recordFromAttributes(service, feature.attributes || {})
    const geometry = geometryFromRings(feature.geometry?.rings)
      || geometryFromPaths(feature.geometry?.paths)
      || geometryFromPoint(feature.geometry?.x, feature.geometry?.y)
    if (!record || !geometry) continue
    const fid = accessFid(record, index)
    index += 1
    features.push({
      type: 'Feature',
      id: fid,
      properties: { ...record, [ACCESS_ID_PROP]: fid },
      geometry,
    })
  }
  return { type: 'FeatureCollection', features }
}

export function accessDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = []
  const push = (label: string, value: unknown) => {
    const shown = text(value)
    if (shown) rows.push({ label, value: shown })
  }
  push('Unit', props.unit)
  if (text(props.name) && text(props.name) !== text(props.unit)) push('Name', props.name)
  push('Manager', props.manager)
  push('Program', props.program)
  push('Acres', props.acres)
  push(text(props.noteLabel) || 'Note', props.note)
  return rows
}
