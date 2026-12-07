import { describe, expect, it } from 'vitest'
import {
  habitatValue,
  pointQueryUrl,
  sageClassLabel,
  sageMatchesState,
  sageRecords,
  wildlifeAtPoint,
  winterRecord,
  WINTER_SERVICES,
  type WinterService,
} from './wildlifeHabitat'

const utah: WinterService = WINTER_SERVICES.find(service => service.id === 'ut-winter-elk') as WinterService

describe('sage-grouse and winter-range point lookup', () => {
  it('names priority, general, and important habitat', () => {
    expect(sageClassLabel('PHMA')).toBe('Priority habitat')
    expect(sageClassLabel('GHMA')).toBe('General habitat')
    expect(sageClassLabel('IHMA')).toBe('Important habitat')
    expect(sageClassLabel('LCHMA')).toBe('')
    expect(sageMatchesState('Idaho_PH_ROD', 'ID')).toBe(true)
    expect(sageMatchesState('NWCO_GH_ROD', 'CO')).toBe(true)
    expect(sageMatchesState('MTDK_PH_ROD', 'MT')).toBe(true)
    expect(sageMatchesState('Utah_GH_ROD', 'UT')).toBe(true)
    expect(sageMatchesState('Wyoming_PH_ROD', 'ID')).toBe(false)
  })

  it('keeps the classes that fall in the selected state', () => {
    const rows = sageRecords('ID', {
      features: [
        { attributes: { Habitat_Type: 'PHMA', EIS_HAB: 'Idaho_PH_ROD' } },
        { attributes: { Habitat_Type: 'PHMA', EIS_HAB: 'Idaho_PH_ROD' } },
        { attributes: { Habitat_Type: 'GHMA', EIS_HAB: 'Utah_GH_ROD' } },
        { attributes: { Habitat_Type: 'LCHMA', EIS_HAB: 'NWCO_LCH_ROD' } },
      ],
    })
    expect(rows).toEqual([
      { label: 'Priority habitat', agency: 'Bureau of Land Management', cls: 'phma' },
    ])
  })

  it('reads a Utah habitat value and ignores an empty hit', () => {
    expect(habitatValue('crucial')).toBe('Crucial')
    expect(habitatValue('substantial')).toBe('Substantial')
    expect(winterRecord(utah, { features: [] })).toBeNull()
    expect(winterRecord(utah, {
      features: [
        { attributes: { VALUE: 'substantial' } },
        { attributes: { VALUE: 'crucial' } },
      ],
    })).toEqual({ species: 'Elk', agency: 'Utah Division of Wildlife Resources', value: 'Crucial' })
  })

  it('asks the public service and skips Idaho winter range', async () => {
    const urls: string[] = []
    const fetchImpl = async (url: string) => {
      urls.push(url)
      const sage = url.includes('HabitatMgmtAreas')
      return {
        ok: true,
        json: async () => sage
          ? { features: [{ attributes: { Habitat_Type: 'IHMA', EIS_HAB: 'Idaho_IH_ROD' } }] }
          : { features: [{ attributes: { VALUE: 'crucial' } }] },
      }
    }
    const rows = await wildlifeAtPoint('ID', -114.2, 42.8, fetchImpl)
    expect(rows.map(row => row.properties.label)).toEqual(['Important habitat'])
    expect(urls.some(url => url.includes('winter') || url.includes('Seasonal'))).toBe(false)
    expect(pointQueryUrl(utah.query, -111.5, 40.5, utah.fields, utah.where)).toContain('SEASON')
  })

  it('names a Colorado winter-range species from a hit', async () => {
    const fetchImpl = async (url: string) => ({
      ok: true,
      json: async () => url.includes('FeatureServer/105')
        ? { features: [{ attributes: { ACTIVITYCO: 'MDWR' } }] }
        : { features: [] },
    })
    const rows = await wildlifeAtPoint('CO', -106.5, 40.2, fetchImpl)
    expect(rows).toEqual([
      {
        layerId: 'co-winter-mule-deer',
        title: 'Mule deer winter range',
        sourceLayer: 'winter',
        properties: { species: 'Mule deer', agency: 'Colorado Parks and Wildlife', value: '' },
      },
    ])
  })
})
