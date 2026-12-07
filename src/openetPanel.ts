/** Place-of-use control. The OpenET request runs only after this button is pressed. */

import { OPENET_BUTTON } from './openet'

export function createWaterUseButton(onPress: () => void): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'header-btn'
  button.textContent = OPENET_BUTTON
  button.title = 'Satellite estimate for the last full year. Not the amount on the water right.'
  button.setAttribute('aria-description', button.title)
  button.addEventListener('click', () => {
    if (button.disabled) return
    button.disabled = true
    button.textContent = 'Loading water use…'
    onPress()
  })
  return button
}
