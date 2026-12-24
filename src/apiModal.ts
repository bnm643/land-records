/** Compact API & x402 discovery modal for the public map. */

export const API_HASH = '#api'
export const API_ORIGIN = 'https://api.openlandrecords.org'
export const GALLATIN_LAT = '45.6770'
export const GALLATIN_LON = '-111.0429'

export const API_SAMPLE_CURL = `curl -s "${API_ORIGIN}/sample"`
export const API_PAID_CURL =
  `curl -sD- "${API_ORIGIN}/v1/parcel-dossier?lat=${GALLATIN_LAT}&lon=${GALLATIN_LON}"`
export const API_MCP_URL = `${API_ORIGIN}/mcp`

export const API_ENDPOINTS = [
  {
    method: 'GET',
    path: '/v1/parcel-dossier',
    params: 'lat, lon',
    price: '$0.05 USDC',
    summary: '9-section parcel, water, hazard & federal zone dossier',
  },
  {
    method: 'GET',
    path: '/v1/whats-here',
    params: 'lat, lon',
    price: '$0.01 USDC',
    summary: 'point lookup across published layers',
  },
  {
    method: 'GET',
    path: '/v1/water-right',
    params: 'state, id',
    price: '$0.01 USDC',
    summary: 'water right detail & provenance',
  },
  {
    method: 'GET',
    path: '/v1/curtailment',
    params: 'state, status, lat, lon',
    price: '$0.005 USDC',
    summary: 'curtailment status',
  },
] as const

export const API_DISCOVERY_LINKS = [
  { href: `${API_ORIGIN}/sample`, label: 'Free sample' },
  { href: `${API_ORIGIN}/openapi.json`, label: 'OpenAPI JSON' },
  { href: `${API_ORIGIN}/.well-known/x402`, label: 'x402 manifest' },
  { href: `${API_ORIGIN}/llms.txt`, label: 'llms.txt' },
  { href: `${API_ORIGIN}/mcp`, label: 'MCP' },
] as const

export function isApiHash(hash: string): boolean {
  const value = hash.startsWith('#') ? hash.slice(1) : hash
  return value === 'api'
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function apiButtonHtml(): string {
  return `<button type="button" id="api-btn" class="header-btn" title="API and x402 access for this map." aria-haspopup="dialog" aria-controls="api-dialog" aria-description="API and x402 access for this map.">API</button>`
}

function snippetHtml(id: string, label: string, value: string): string {
  return `<div class="api-snippet">
    <div class="api-snippet-head">
      <span>${label}</span>
      <button type="button" class="header-btn api-copy" data-copy="${id}">Copy</button>
    </div>
    <pre id="${id}"><code>${escapeHtml(value)}</code></pre>
  </div>`
}

export function apiModalHtml(): string {
  const rows = API_ENDPOINTS.map(row => `<tr>
      <td><code>${row.method} ${row.path}</code><span class="api-params">${row.params}</span></td>
      <td>${row.price}</td>
      <td>${escapeHtml(row.summary)}</td>
    </tr>`).join('')
  const links = API_DISCOVERY_LINKS.map(link =>
    `<a href="${link.href}" target="_blank" rel="noopener noreferrer">${link.label}</a>`,
  ).join('')
  return `<dialog id="api-dialog" closedby="any" aria-labelledby="api-title">
    <div class="api-dialog-head">
      <h1 id="api-title" tabindex="-1">API &amp; x402</h1>
      <button type="button" id="api-close" class="header-btn">Close</button>
    </div>
    <p class="api-lead">Free public map. Programmatic access uses x402: pay-per-call USDC on Base, with no accounts or API keys. An MCP server and a free sample endpoint are available too.</p>
    <div class="api-table-wrap">
      <table class="api-table">
        <thead><tr><th>Endpoint</th><th>Price</th><th>Returns</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="fine">An unpaid GET on a paid path returns HTTP 402. Retry with <code>X-PAYMENT</code> or <code>PAYMENT-SIGNATURE</code>.</p>
    ${snippetHtml('api-sample-curl', 'Free sample', API_SAMPLE_CURL)}
    ${snippetHtml('api-paid-curl', 'Paid x402 · Gallatin County, MT', API_PAID_CURL)}
    ${snippetHtml('api-mcp-url', 'MCP server', API_MCP_URL)}
    <p class="api-links">${links}</p>
  </dialog>`
}

export interface ApiModalBinding {
  open: (opts?: { syncHash?: boolean }) => void
  close: () => void
  holdsHash: () => boolean
}

function dialogEl(): HTMLDialogElement | null {
  const node = document.getElementById('api-dialog')
  return node instanceof HTMLDialogElement ? node : null
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.insetInlineStart = '-9999px'
    document.body.append(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}

async function copySnippet(button: HTMLButtonElement) {
  const id = button.dataset.copy || ''
  const source = document.getElementById(id)
  const text = source?.textContent || ''
  const previous = button.textContent
  button.textContent = (await writeClipboard(text)) ? 'Copied' : 'Copy failed'
  window.setTimeout(() => {
    button.textContent = previous || 'Copy'
  }, 1400)
}

export function bindApiModal(writeMapHash: () => void): ApiModalBinding {
  const dialog = dialogEl()
  const button = document.getElementById('api-btn')
  let holding = false

  const setHash = () => {
    if (location.hash === API_HASH) return
    history.replaceState(null, '', `${location.pathname}${location.search}${API_HASH}`)
  }

  const open = (opts?: { syncHash?: boolean }) => {
    if (!dialog) return
    holding = true
    if (opts?.syncHash !== false) setHash()
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    document.getElementById('api-title')?.focus()
  }

  const close = () => {
    if (!dialog) return
    if (dialog.open) dialog.close()
  }

  const onClosed = () => {
    holding = false
    if (isApiHash(location.hash)) writeMapHash()
  }

  button?.addEventListener('click', () => open())
  document.getElementById('api-close')?.addEventListener('click', () => close())
  dialog?.addEventListener('cancel', event => {
    event.preventDefault()
    close()
  })
  dialog?.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    close()
  })
  dialog?.addEventListener('close', onClosed)
  dialog?.addEventListener('click', event => {
    if (event.target === dialog) close()
  })
  dialog?.querySelectorAll<HTMLButtonElement>('.api-copy').forEach(copyBtn => {
    copyBtn.addEventListener('click', () => { void copySnippet(copyBtn) })
  })

  return {
    open,
    close,
    holdsHash: () => holding || Boolean(dialog?.open),
  }
}
