/**
 * Atom or RSS for one area. Reads the static changes index.
 * No account, no email, and no fields beyond that index.
 */

import { parseNoticeCatalog } from '../../src/activity.ts'
import { handleFeed, parseCatalog } from '../../src/areaFeed.ts'

type Context = {
  request: Request
}

export async function onRequest(context: Context): Promise<Response> {
  const url = new URL(context.request.url)
  let catalog = null
  let notices: ReturnType<typeof parseNoticeCatalog> = []
  try {
    const [index, activity] = await Promise.all([
      fetch(`${url.origin}/data/changes/recent.json`),
      fetch(`${url.origin}/data/activity/notices.json`),
    ])
    if (index.ok) catalog = parseCatalog(await index.json())
    if (activity.ok) notices = parseNoticeCatalog(await activity.json())
  } catch {
    catalog = null
  }
  const result = handleFeed(url, catalog, undefined, notices)
  return new Response(result.body, {
    status: result.status,
    headers: {
      'content-type': result.contentType,
      'cache-control': result.status === 200 ? 'public, max-age=300' : 'no-store',
    },
  })
}
