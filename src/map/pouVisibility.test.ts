import { describe, expect, it } from 'vitest'
import { basinPouOutlinesAllowed } from './pouVisibility'

describe('basinPouOutlinesAllowed', () => {
  it('hides today’s POU outlines on the archive unless asked', () => {
    expect(basinPouOutlinesAllowed('wayback', false)).toBe(false)
    expect(basinPouOutlinesAllowed('wayback', true)).toBe(true)
  })

  it('keeps current-satellite POU behavior', () => {
    expect(basinPouOutlinesAllowed('current', false)).toBe(true)
  })
})
