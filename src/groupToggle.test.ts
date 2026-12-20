import { describe, expect, it } from 'vitest'
import {
  applyGroupCheck,
  formatGroupCount,
  groupActiveCount,
  groupCheckDom,
  groupCheckState,
  groupHasMasterToggle,
  nextGroupChecks,
} from './groupToggle'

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

  it('gives every layer group the same control, including ownership and infrastructure', () => {
    expect(groupHasMasterToggle('water')).toBe(true)
    expect(groupHasMasterToggle('ownership')).toBe(true)
    expect(groupHasMasterToggle('hunting')).toBe(true)
    expect(groupHasMasterToggle('infrastructure')).toBe(true)
    expect(groupHasMasterToggle('grazing')).toBe(true)
    expect(groupHasMasterToggle('hazards')).toBe(true)
    expect(groupHasMasterToggle('field')).toBe(true)
    expect(groupHasMasterToggle('reference')).toBe(true)
    expect(groupHasMasterToggle('terrain')).toBe(true)
    expect(groupHasMasterToggle('imagery')).toBe(false)
  })

  it('turns every layer on from off or mixed, and off only when the group is fully on', () => {
    expect(nextGroupChecks([false, false, false])).toEqual([true, true, true])
    expect(nextGroupChecks([true, false, false])).toEqual([true, true, true])
    expect(nextGroupChecks([true, true, true])).toEqual([false, false, false])
  })

  it('writes the group box after an all-on or all-off click', () => {
    const box = { checked: false, indeterminate: false }
    const turnedOn = nextGroupChecks([false, true, false])
    applyGroupCheck(box, turnedOn)
    expect(turnedOn).toEqual([true, true, true])
    expect(box).toEqual({ checked: true, indeterminate: false })
    const turnedOff = nextGroupChecks(turnedOn)
    applyGroupCheck(box, turnedOff)
    expect(turnedOff).toEqual([false, false, false])
    expect(box).toEqual({ checked: false, indeterminate: false })
  })
})

describe('section active layer counts', () => {
  it('reports how many layers in the section are on', () => {
    expect(groupActiveCount([])).toEqual({ on: 0, total: 0 })
    expect(groupActiveCount([false, false, false, false, false, false, false])).toEqual({ on: 0, total: 7 })
    expect(groupActiveCount([true, true, true, false, false, false, false])).toEqual({ on: 3, total: 7 })
    expect(groupActiveCount([true, true, true, true, true, true, true])).toEqual({ on: 7, total: 7 })
  })

  it('formats a compact on/total count for the section header', () => {
    expect(formatGroupCount(0, 7)).toBe('0/7')
    expect(formatGroupCount(3, 7)).toBe('3/7')
    expect(formatGroupCount(7, 7)).toBe('7/7')
  })

  it('updates the count after all-on, all-off, and a single layer change', () => {
    const start = [true, false, false, false, false, false, false]
    expect(formatGroupCount(groupActiveCount(start).on, groupActiveCount(start).total)).toBe('1/7')
    const allOn = nextGroupChecks(start)
    expect(formatGroupCount(groupActiveCount(allOn).on, groupActiveCount(allOn).total)).toBe('7/7')
    const allOff = nextGroupChecks(allOn)
    expect(formatGroupCount(groupActiveCount(allOff).on, groupActiveCount(allOff).total)).toBe('0/7')
    const oneOn = [...allOff]
    oneOn[2] = true
    expect(groupCheckState(oneOn)).toBe('mixed')
    expect(formatGroupCount(groupActiveCount(oneOn).on, groupActiveCount(oneOn).total)).toBe('1/7')
  })

  it('recounts when the viewport drops layers from the section', () => {
    const utah = [true, true, false, false]
    expect(formatGroupCount(groupActiveCount(utah).on, groupActiveCount(utah).total)).toBe('2/4')
    const coloradoOnly = [true, false]
    expect(formatGroupCount(groupActiveCount(coloradoOnly).on, groupActiveCount(coloradoOnly).total)).toBe('1/2')
  })
})
