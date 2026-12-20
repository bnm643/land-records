import { waypointPinSvg } from './waypointIcons'
import { categoryDef, formatCoords, type Waypoint } from './waypoints'

export function waypointsDrawerHtml(): string {
  return `
    <section id="waypoints-drawer" class="waypoints-drawer" hidden aria-labelledby="waypoints-title">
      <header class="waypoints-header">
        <h2 id="waypoints-title">Waypoints <span id="waypoints-count"></span></h2>
        <button type="button" id="waypoints-hide" class="header-btn">Hide</button>
      </header>
      <div class="waypoints-toolbar">
        <label class="waypoint-check"><input type="checkbox" id="waypoints-show" checked /> Show pins</label>
        <label class="waypoint-filter">Category <select id="waypoints-filter" aria-label="Filter waypoints by category"></select></label>
        <button type="button" id="waypoints-export-gpx" class="header-btn">Export GPX</button>
        <button type="button" id="waypoints-export-geojson" class="header-btn">Export GeoJSON</button>
        <label class="header-btn waypoint-import">Import
          <input id="waypoints-import" type="file" accept=".gpx,.geojson,.json,application/gpx+xml,application/geo+json,application/json" hidden />
        </label>
      </div>
      <p id="waypoints-status" class="fine" role="status"></p>
      <div class="waypoints-body">
        <form id="waypoint-form" hidden>
          <div class="waypoint-editor-head">
            <span id="waypoint-icon" class="waypoint-mini" aria-hidden="true"></span>
            <label class="waypoint-field">Title <input id="waypoint-title" type="text" maxlength="120" autocomplete="off" /></label>
          </div>
          <label class="waypoint-field">Notes <textarea id="waypoint-notes" rows="3" maxlength="4000"></textarea></label>
          <label class="waypoint-field">Category <select id="waypoint-category"></select></label>
          <div class="waypoint-color-row">
            <label class="waypoint-field">Color <input id="waypoint-color" type="color" value="#b45309" /></label>
            <button type="button" id="waypoint-color-reset" class="header-btn">Category color</button>
          </div>
          <div id="waypoint-swatches" class="waypoint-swatches" role="group" aria-label="Category colors"></div>
          <p id="waypoint-coords" class="waypoint-coords"></p>
          <p class="waypoint-links">
            <span class="copy">
              <button type="button" id="waypoint-copy" class="header-btn">Copy coordinates</button>
              <span class="tip" role="status"></span>
            </span>
            <a id="waypoint-google" class="header-btn" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps">Google Maps</a>
            <a id="waypoint-apple" class="header-btn" target="_blank" rel="noopener noreferrer" href="https://maps.apple.com">Apple Maps</a>
          </p>
          <p id="waypoint-meta" class="fine"></p>
          <p class="waypoint-actions">
            <button type="button" id="waypoint-fly" class="header-btn">Fly to pin</button>
            <button type="button" id="waypoint-delete" class="header-btn">Delete</button>
          </p>
        </form>
        <ul id="waypoints-list" class="waypoints-list"></ul>
        <p class="fine">Saved in this browser only.</p>
      </div>
    </section>`
}

export function renderWaypointList(
  list: HTMLElement,
  waypoints: readonly Waypoint[],
  selectedId: string | null,
  emptyLabel: string,
): void {
  list.replaceChildren()
  if (!waypoints.length) {
    const empty = document.createElement('li')
    empty.className = 'waypoint-empty'
    empty.textContent = emptyLabel
    list.append(empty)
    return
  }
  for (const wp of waypoints) list.append(waypointRow(wp, wp.id === selectedId))
}

function waypointRow(wp: Waypoint, selected: boolean): HTMLLIElement {
  const row = document.createElement('li')
  row.className = selected ? 'waypoint-row is-selected' : 'waypoint-row'
  row.dataset.id = wp.id

  const main = document.createElement('button')
  main.type = 'button'
  main.className = 'waypoint-row-main'
  main.dataset.action = 'select'
  if (selected) main.setAttribute('aria-current', 'true')

  const icon = document.createElement('span')
  icon.className = 'waypoint-mini'
  icon.innerHTML = waypointPinSvg(wp.category, wp.color, selected)

  const text = document.createElement('span')
  const title = document.createElement('span')
  title.className = 'waypoint-row-title'
  title.textContent = wp.title
  const meta = document.createElement('span')
  meta.className = 'waypoint-row-meta'
  meta.textContent = `${categoryDef(wp.category).label} · ${formatCoords(wp.lat, wp.lng)}`
  text.append(title, meta)
  main.append(icon, text)

  const fly = document.createElement('button')
  fly.type = 'button'
  fly.className = 'header-btn'
  fly.dataset.action = 'fly'
  fly.textContent = 'Fly'
  fly.setAttribute('aria-label', `Fly to ${wp.title}`)

  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'header-btn'
  remove.dataset.action = 'delete'
  remove.textContent = 'Delete'
  remove.setAttribute('aria-label', `Delete ${wp.title}`)

  row.append(main, fly, remove)
  return row
}
