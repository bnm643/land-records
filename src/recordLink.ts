import { parseWaterRight } from './wrLinks'

/** Fill an official-record template from published feature properties. */
export function officialRecordUrl(
  template: string,
  props: Record<string, unknown>,
): string | null {
  const raw = props.wr == null ? '' : String(props.wr).trim()
  const wr = (raw.split(',')[0] || '').trim()
  const parsed = wr ? parseWaterRight(wr) : null
  const values: Record<string, string> = {
    basin: parsed?.basin ?? (props.b == null ? '' : String(props.b)),
    seq: parsed?.seq ?? '',
    suffix: parsed?.suffix ?? '',
    wr,
    id: props.id == null ? '' : String(props.id).trim(),
    doc: props.doc == null ? '' : String(props.doc).trim(),
  }
  if (template === '{doc}') {
    return values.doc.startsWith('http') ? values.doc : null
  }
  if (template.includes('{basin}') && !parsed) return null
  if (template.includes('{id}') && !values.id) return null
  let url = template
  for (const [key, value] of Object.entries(values)) {
    url = url.replaceAll(`{${key}}`, encodeURIComponent(value))
  }
  if (url.includes('{')) return null
  try {
    const parsedUrl = new URL(url)
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') return null
    return parsedUrl.toString()
  } catch {
    return null
  }
}
