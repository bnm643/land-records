/**
 * Atom feed for one right or application id.
 * A static file at public/feeds/right/<id>.xml is served first when the build
 * has already written it. This function covers an id that has no static file yet.
 * It reads /data/events/all.jsonl from the same site. Email delivery is not provided.
 */

const TYPES = new Set([
  'transfer_application',
  'new_application',
  'permit_issued',
  'license_issued',
  'change_of_ownership',
  'legal_notice',
  'other',
])

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function atom(events, title, selfUrl) {
  const newest = events.length ? events[0].filed : new Date().toISOString().slice(0, 10)
  const entries = events.map(event => `
  <entry>
    <title>${escapeXml(event.summary)}</title>
    <id>urn:land-records:event:${escapeXml(event.id)}</id>
    <updated>${escapeXml(event.filed)}T00:00:00Z</updated>
    <link rel="alternate" href="${escapeXml(event.source_url)}"/>
    <summary>${escapeXml(event.summary)} Status: ${escapeXml(event.status)}. Record ${escapeXml(event.record_id)}.</summary>
  </entry>`).join('')
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(title)}</title>
  <id>${escapeXml(selfUrl)}</id>
  <updated>${newest}T00:00:00Z</updated>
  <link rel="self" href="${escapeXml(selfUrl)}"/>
  <subtitle>Discovery feed of published notices. Not a legal source of record. Email delivery is not provided.</subtitle>${entries}
</feed>
`
}

export async function onRequest(context) {
  const raw = String(context.params.id || '').replace(/\.xml$/i, '')
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(raw)) {
    return new Response('Not found', { status: 404 })
  }
  const origin = new URL(context.request.url).origin
  const log = await fetch(`${origin}/data/events/all.jsonl`)
  let events = []
  if (log.ok) {
    events = (await log.text())
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        try { return JSON.parse(line) } catch { return null }
      })
      .filter(event => event && event.record_id === raw && TYPES.has(event.type))
      .sort((a, b) => String(b.filed).localeCompare(String(a.filed)))
  }
  const selfUrl = `${origin}/feeds/right/${encodeURIComponent(raw)}.xml`
  return new Response(atom(events, `Open Land Records activity for ${raw}`, selfUrl), {
    headers: {
      'content-type': 'application/atom+xml; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  })
}
