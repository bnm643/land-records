/**
 * Discreet contact form for the public map. Loads only after the shell
 * is on the page. No destination address is ever shown.
 */

type Config = { ok: boolean; sitekey?: string }

const ACTION = 'contact'

function $(id: string): HTMLElement {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing #${id}`)
  return node
}

function lightDismiss(dialog: HTMLDialogElement) {
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })
}

function loadTurnstile(): Promise<void> {
  const w = window as unknown as { turnstile?: { render: Function; reset: Function } }
  if (w.turnstile) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-contact-turnstile]')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('turnstile')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.dataset.contactTurnstile = '1'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('turnstile'))
    document.head.append(script)
  })
}

function renderMount(about: HTMLElement) {
  if (document.getElementById('contact-btn')) return
  const button = document.createElement('button')
  button.type = 'button'
  button.id = 'contact-btn'
  button.className = about.classList.contains('header-btn') ? 'header-btn' : 'text-link'
  button.textContent = 'Contact'
  const nav = about.closest('.site-links')
  if (nav) {
    const sep = document.createElement('span')
    sep.className = 'site-link-sep'
    sep.setAttribute('aria-hidden', 'true')
    sep.textContent = '·'
    nav.append(sep, button)
  } else {
    about.insertAdjacentElement('afterend', button)
  }

  const dialog = document.createElement('dialog')
  dialog.id = 'contact-dialog'
  dialog.setAttribute('closedby', 'any')
  dialog.setAttribute('aria-labelledby', 'contact-title')
  dialog.innerHTML = `
    <h1 id="contact-title" tabindex="-1">Contact</h1>
    <p class="fine">Send a short message about this map. Leave an email if you would like a reply.</p>
    <form id="contact-form" class="contact-form">
      <label for="contact-name">Name <span class="fine">(optional)</span></label>
      <input id="contact-name" name="name" type="text" maxlength="120" autocomplete="name" />
      <label for="contact-email">Email <span class="fine">(optional)</span></label>
      <input id="contact-email" name="email" type="email" maxlength="200" autocomplete="email" />
      <label for="contact-message">Message</label>
      <textarea id="contact-message" name="message" required maxlength="4000" rows="6"></textarea>
      <div id="contact-turnstile"></div>
      <p id="contact-status" class="fine" role="status"></p>
      <div class="contact-actions">
        <button type="submit" id="contact-send" class="header-btn">Send</button>
        <button type="button" id="contact-close" class="header-btn">Close</button>
      </div>
    </form>
  `
  document.body.append(dialog)
  lightDismiss(dialog)
}

async function openForm() {
  const dialog = $('contact-dialog') as HTMLDialogElement
  const status = $('contact-status')
  const send = $('contact-send') as HTMLButtonElement
  status.textContent = ''
  status.className = 'fine'
  dialog.showModal()
  $('contact-title').focus()

  let config: Config
  try {
    const res = await fetch('/api/contact', { headers: { accept: 'application/json' } })
    config = await res.json() as Config
  } catch {
    status.textContent = 'Contact is unavailable right now. Please try again later.'
    status.classList.add('err')
    return
  }
  if (!config.ok || !config.sitekey) {
    status.textContent = 'Contact is unavailable right now. Please try again later.'
    status.classList.add('err')
    send.disabled = true
    return
  }
  send.disabled = false
  try {
    await loadTurnstile()
  } catch {
    status.textContent = 'The spam check could not load. Please try again later.'
    status.classList.add('err')
    return
  }
  const api = (window as unknown as { turnstile: { render: Function; reset: Function } }).turnstile
  const mount = $('contact-turnstile')
  const existing = mount.dataset.widgetId
  if (existing) {
    api.reset(existing)
    return
  }
  const widgetId = api.render(mount, {
    sitekey: config.sitekey,
    action: ACTION,
    theme: 'auto',
  })
  mount.dataset.widgetId = String(widgetId)
}

function resetWidget() {
  const mount = document.getElementById('contact-turnstile')
  const id = mount?.dataset.widgetId
  const api = (window as unknown as { turnstile?: { reset: Function } }).turnstile
  if (id && api) api.reset(id)
}

async function submitForm(event: Event) {
  event.preventDefault()
  const status = $('contact-status')
  const send = $('contact-send') as HTMLButtonElement
  const form = $('contact-form') as HTMLFormElement
  status.textContent = ''
  status.className = 'fine'
  const data = new FormData(form)
  const tokenInput = form.querySelector<HTMLInputElement>('[name="cf-turnstile-response"]')
  const payload = {
    name: String(data.get('name') || ''),
    email: String(data.get('email') || ''),
    message: String(data.get('message') || ''),
    token: tokenInput?.value || '',
  }
  if (!payload.message.trim()) {
    status.textContent = 'Please write a message.'
    status.classList.add('err')
    return
  }
  send.disabled = true
  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = await res.json().catch(() => ({ ok: false })) as { ok?: boolean; error?: string }
    if (res.ok && body.ok) {
      form.reset()
      status.textContent = 'Thanks. We received your message.'
      status.classList.add('ok')
      return
    }
    if (res.status === 429) status.textContent = 'Please wait a little while before sending another message.'
    else if (body.error === 'invalid_email') status.textContent = 'That email address does not look valid.'
    else if (body.error === 'missing_message') status.textContent = 'Please write a message.'
    else status.textContent = 'Something went wrong. Please try again.'
    status.classList.add('err')
  } catch {
    status.textContent = 'Something went wrong. Please try again.'
    status.classList.add('err')
  } finally {
    send.disabled = false
    resetWidget()
  }
}

function wire() {
  const about = document.getElementById('about-btn')
  if (!about) return false
  renderMount(about)
  $('contact-btn').addEventListener('click', () => { void openForm() })
  $('contact-close').addEventListener('click', () => {
    ;($('contact-dialog') as HTMLDialogElement).close()
  })
  $('contact-form').addEventListener('submit', event => { void submitForm(event) })
  return true
}

function boot() {
  if (wire()) return
  const started = Date.now()
  const timer = window.setInterval(() => {
    if (wire() || Date.now() - started > 30_000) window.clearInterval(timer)
  }, 50)
}

boot()
