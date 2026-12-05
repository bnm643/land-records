import { describe, expect, it } from 'vitest'
import { officialRecordUrl } from './recordLink'

const REPORT =
  'https://research.idwr.idaho.gov/apps/shared/WrExtSearch/Reports/WaterRightReport?basin={basin}&seq={seq}&suffix={suffix}'

describe('officialRecordUrl', () => {
  it('builds an IDWR water-right report from the published number', () => {
    const url = officialRecordUrl(REPORT, { wr: '63-1200A' })
    expect(url).toBe(
      'https://research.idwr.idaho.gov/apps/shared/WrExtSearch/Reports/WaterRightReport?basin=63&seq=1200&suffix=A',
    )
  })

  it('returns null when the right number does not parse', () => {
    expect(officialRecordUrl(REPORT, { wr: 'not-a-right' })).toBeNull()
  })

  it('uses a well id in the documents template', () => {
    const url = officialRecordUrl(
      'https://research.idwr.idaho.gov/apps/Shared/LfRelatedDocs/Home/SearchWcGet?WellID={id}',
      { id: '286086' },
    )
    expect(url).toContain('WellID=286086')
  })

  it('rejects non-http templates', () => {
    expect(officialRecordUrl('javascript:alert(1)', {})).toBeNull()
  })
})
