import { describe, expect, it } from 'vitest'
import {
  affectNote,
  hucFromAttributes,
  relateWatershed,
  relationSentence,
  walkDownstream,
} from './watershed'

describe('watershed context', () => {
  const pin = '170501140403'
  const next = '170501140404'
  const further = '170501140405'
  const lookup = (code: string) => (code === pin ? next : code === next ? further : null)

  it('walks downstream at most 12 steps', () => {
    expect(walkDownstream(pin, lookup)).toEqual([next, further])
    expect(hucFromAttributes({ huc12: pin, name: 'Crane Creek-Boise River', tohuc: next })).toEqual({
      code: pin,
      name: 'Crane Creek-Boise River',
      downstream: next,
    })
  })

  it('notes the same HUC and a right downstream of the pin, and not an upstream right', () => {
    const downPin = walkDownstream(pin, lookup)
    expect(relateWatershed(pin, pin, downPin, [])).toBe('same')
    expect(relateWatershed(pin, next, downPin, [])).toBe('downstream')
    expect(relateWatershed(next, pin, walkDownstream(next, lookup), downPin)).toBe('upstream')
    expect(affectNote('same')).toMatch(/May affect you/)
    expect(affectNote('downstream')).toMatch(/not a determination/)
    expect(affectNote('upstream')).toBeNull()
    expect(relationSentence('unknown')).toMatch(/Pin a place/)
    expect(relationSentence('same', 'Crane Creek-Boise River')).toContain('Crane Creek-Boise River')
  })
})
