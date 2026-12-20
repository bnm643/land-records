/** Compact Offline drawer markup. Behavior is wired from the map app. */

export function offlineDrawerHtml(): string {
  return `
    <section id="offline-drawer" class="offline-drawer" hidden aria-labelledby="offline-title">
      <header class="offline-header">
        <h2 id="offline-title">Offline</h2>
        <button type="button" id="offline-hide" class="header-btn">Hide</button>
      </header>
      <div class="offline-body">
        <p class="fine">Save the current map view for field use with no cell service. Tiles and record files stay in this browser.</p>
        <fieldset class="offline-source">
          <legend>Area</legend>
          <label><input type="radio" name="offline-source" value="viewport" checked /> Current map view</label>
          <label><input type="radio" name="offline-source" value="bbox" /> Chosen box</label>
        </fieldset>
        <div id="offline-bbox" class="offline-bbox" hidden>
          <label>West <input id="offline-west" type="number" step="0.0001" inputmode="decimal" /></label>
          <label>South <input id="offline-south" type="number" step="0.0001" inputmode="decimal" /></label>
          <label>East <input id="offline-east" type="number" step="0.0001" inputmode="decimal" /></label>
          <label>North <input id="offline-north" type="number" step="0.0001" inputmode="decimal" /></label>
        </div>
        <p id="offline-box-label" class="fine"></p>
        <div class="offline-zooms">
          <label>Min zoom <input id="offline-min-zoom" type="number" min="8" max="16" value="11" /></label>
          <label>Max zoom <input id="offline-max-zoom" type="number" min="8" max="16" value="13" /></label>
        </div>
        <fieldset class="offline-basemaps">
          <legend>Basemap tiles</legend>
          <label><input type="checkbox" id="offline-sat" checked /> Satellite</label>
          <label><input type="checkbox" id="offline-topo" checked /> Topo map</label>
          <label><input type="checkbox" id="offline-streets" /> Streets</label>
        </fieldset>
        <p id="offline-estimate" class="fine" role="status"></p>
        <p id="offline-storage" class="fine"></p>
        <div class="offline-progress-wrap" hidden>
          <progress id="offline-progress" max="1" value="0"></progress>
          <p id="offline-progress-label" class="fine" role="status"></p>
        </div>
        <p class="offline-actions">
          <button type="button" id="offline-download" class="header-btn">Download area</button>
          <button type="button" id="offline-cancel" class="header-btn" hidden>Cancel</button>
        </p>
        <h3>Saved areas</h3>
        <ul id="offline-saved" class="offline-saved"></ul>
        <p id="offline-status" class="fine" role="status"></p>
      </div>
    </section>`
}

export function renderSavedAreas(
  list: HTMLElement,
  areas: Array<{ id: string; label: string; bytes: number; tileCount: number }>,
  formatBytes: (bytes: number) => string,
): void {
  list.replaceChildren()
  if (!areas.length) {
    const empty = document.createElement('li')
    empty.className = 'offline-empty'
    empty.textContent = 'No saved areas yet.'
    list.append(empty)
    return
  }
  for (const area of areas) {
    const row = document.createElement('li')
    row.className = 'offline-saved-row'
    const text = document.createElement('span')
    text.textContent = `${area.label} · ${area.tileCount} tiles · ${formatBytes(area.bytes)}`
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'header-btn'
    del.dataset.deleteArea = area.id
    del.textContent = 'Delete'
    row.append(text, del)
    list.append(row)
  }
}
