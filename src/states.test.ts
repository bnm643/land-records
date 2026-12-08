import { describe, expect, it } from 'vitest'
import catalogJson from '../public/data/states.json'
import { fieldLabel, layerMatchesState, parseCatalog, stateById } from './states'

const catalog = parseCatalog(catalogJson)

describe('state catalog', () => {
  it('maps the shared water-right labels and keeps state names in data', () => {
    expect(fieldLabel(catalog, 'wr')).toBe('Water right')
    expect(fieldLabel(catalog, 'o')).toBe('Owner')
    expect(fieldLabel(catalog, 'src')).toBe('Source')
    expect(fieldLabel(catalog, 'y')).toBe('Priority date')
    expect(fieldLabel(catalog, 'cfs')).toBe('Diversion rate (cubic feet per second)')
    expect(fieldLabel(catalog, 'gpm')).toBe('Pumping rate (gallons per minute)')
    expect(fieldLabel(catalog, 'af')).toBe('Annual volume (acre-feet)')
    expect(fieldLabel(catalog, 'u')).toBe('Use')
    expect(fieldLabel(catalog, 'st')).toBe('Status')
    expect(stateById(catalog, 'ID')?.source).toBe('IDWR')
    expect(stateById(catalog, 'CO')?.source).toBe('CDSS')
    expect(stateById(catalog, 'CO')?.ready).toBe(true)
    expect(stateById(catalog, 'CO')?.areasPath).toBe('/data/co-areas.json')
    expect(fieldLabel(catalog, 'pd')).toBe('Priority date')
    expect(fieldLabel(catalog, 'div')).toBe('Division')
  })

  it('keeps national layers on every state and hides another state’s layers', () => {
    expect(layerMatchesState('US', 'CO')).toBe(true)
    expect(layerMatchesState('ID', 'ID')).toBe(true)
    expect(layerMatchesState('ID', 'CO')).toBe(false)
    expect(layerMatchesState('ID,CO,UT,MT,WY,OR,NV', 'MT')).toBe(true)
    expect(layerMatchesState('ID,CO,UT,MT,WY,OR,NV', 'NV')).toBe(true)
    expect(layerMatchesState('ID,CO,UT,MT,WY,OR,NV', 'WA')).toBe(false)
    expect(stateById(catalog, 'OR')?.source).toBe('OWRD')
    expect(stateById(catalog, 'NV')?.source).toBe('NDWR')
    expect(stateById(catalog, 'WY')?.source).toBe('SEO')
    expect(stateById(catalog, 'WY')?.areasPath).toBeNull()
    expect(stateById(catalog, 'OR')?.ready).toBe(true)
    expect(stateById(catalog, 'NV')?.ready).toBe(true)
  })
})
