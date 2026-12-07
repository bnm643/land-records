import { describe, expect, it } from 'vitest'
import { groupCheckDom, groupCheckState, MASTER_GROUPS } from './groupToggle'

describe('group master toggle', () => {
  it('is off, on, or mixed from the layers in the group', () => {
    expect(groupCheckState([])).toBe('off')
    expect(groupCheckState([false, false])).toBe('off')
    expect(groupCheckState([true, true])).toBe('on')
    expect(groupCheckState([true, false])).toBe('mixed')
  })

  it('uses the native indeterminate flag for a mixed group', () => {
    expect(groupCheckDom('on')).toEqual({ checked: true, indeterminate: false })
    expect(groupCheckDom('off')).toEqual({ checked: false, indeterminate: false })
    expect(groupCheckDom('mixed')).toEqual({ checked: false, indeterminate: true })
  })

  it('covers water, hunting, terrain, sage-grouse, and winter range with the same control', () => {
    expect(MASTER_GROUPS).toEqual(['water', 'hunting', 'terrain', 'sage-grouse', 'winter-range'])
  })
})
