/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest'
import { OPENET_BUTTON } from './openet'
import { createWaterUseButton } from './openetPanel'

describe('Show water use button', () => {
  it('does not call OpenET until it is pressed', () => {
    const onPress = vi.fn()
    const button = createWaterUseButton(onPress)
    expect(button.textContent).toBe(OPENET_BUTTON)
    expect(button.type).toBe('button')
    expect(onPress).not.toHaveBeenCalled()
    button.click()
    expect(onPress).toHaveBeenCalledOnce()
    button.click()
    expect(onPress).toHaveBeenCalledOnce()
  })
})
