/** Filed disputes and protest windows for a water right.
 *
 * A court case or a protested permit is a filed record. A protest window is
 * only the published deadline to object. The two stay in separate chips.
 */

import { formatCalendarDate } from './transfersNearby'
import { rightsOnPlace } from './pouPodLinks'

export const DISPUTE_LAYER_ID = 'water-disputes'
export const DISPUTE_CHIP_LIMIT = 8
export const FILED_PROTEST_STATUS = 'Ready for action, protested'

export const DISPUTE_KINDS = ['court-case', 'filed-protest', 'filed-objection'] as const
export type DisputeKind = (typeof DISPUTE_KINDS)[number]
export type DisputeChipKind = DisputeKind | 'protest-window'

export interface DisputeRecord {
  state: string
  wr: string
  kind: DisputeKind
  caseNumber: string
  url: string
  source: string
  detail: string
}

export interface ProtestWindow {
  wr: string
  deadline: string
  url: string
  source: string
}

export interface DisputeChip {
  kind: DisputeChipKind
  title: string
  detail: string
  url: string
  source: string
}

export interface NoticeLike {
  recordId?: string
  protest?: string
  url?: string
  source?: string
  example?: boolean
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

export function disputeKey(wr: string): string {
  return wr.replace(/\s+/g, '').toUpperCase()
}

function httpsUrl(value: string): string {
  const text = value.trim()
  if (text.startsWith('https://') || text.startsWith('http://')) return text
  return ''
}

export function parseDisputeIndex(payload: unknown): DisputeRecord[] {
  const rows = payload && typeof payload === 'object'
    ? (payload as { records?: unknown }).records
    : null
  if (!Array.isArray(rows)) return []
  const out: DisputeRecord[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as Partial<DisputeRecord>
    const wr = typeof item.wr === 'string' ? item.wr.trim() : ''
    const kind = item.kind
    if (!wr || !kind || !DISPUTE_KINDS.includes(kind)) continue
    if (kind === 'court-case' && !(item.caseNumber || '').trim()) continue
    out.push({
      state: typeof item.state === 'string' ? item.state.trim() : '',
      wr,
      kind,
      caseNumber: typeof item.caseNumber === 'string' ? item.caseNumber.trim() : '',
      url: httpsUrl(typeof item.url === 'string' ? item.url : ''),
      source: typeof item.source === 'string' ? item.source.trim() : '',
      detail: typeof item.detail === 'string' ? item.detail.trim() : '',
    })
  }
  return out
}

export function filedProtestStatus(status: string): boolean {
  return status.trim().toLowerCase() === FILED_PROTEST_STATUS.toLowerCase()
}

/** Rights named on a place of use, plus the single right on a diversion. */
export function disputeRights(props: Record<string, unknown> | null | undefined): string[] {
  const listed = rightsOnPlace(props)
  const one = props?.wr == null ? '' : String(props.wr).trim()
  if (one && !listed.some(item => disputeKey(item) === disputeKey(one))) listed.unshift(one)
  return listed.filter(Boolean)
}

export function disputesForRights(
  records: readonly DisputeRecord[],
  rights: readonly string[],
  status = '',
): DisputeRecord[] {
  const wanted = new Set(rights.map(disputeKey).filter(Boolean))
  const hits = records.filter(record => wanted.has(disputeKey(record.wr)))
  if (filedProtestStatus(status) && !hits.some(hit => hit.kind === 'filed-protest' && wanted.has(disputeKey(hit.wr)))) {
    const wr = rights.find(item => item.trim()) || ''
    if (wr) {
      hits.push({
        state: 'NV',
        wr,
        kind: 'filed-protest',
        caseNumber: '',
        url: '',
        source: 'Nevada Division of Water Resources',
        detail: '',
      })
    }
  }
  return hits
}

export function protestWindowFromNotice(notice: NoticeLike | null | undefined): ProtestWindow | null {
  if (!notice || notice.example) return null
  const deadline = (notice.protest || '').trim()
  const wr = (notice.recordId || '').trim()
  if (!DAY.test(deadline) || !wr) return null
  return {
    wr,
    deadline,
    url: httpsUrl(notice.url || ''),
    source: (notice.source || '').trim(),
  }
}

export function protestWindowsForRights(
  notices: readonly NoticeLike[],
  rights: readonly string[],
): ProtestWindow[] {
  const wanted = new Set(rights.map(disputeKey).filter(Boolean))
  const out: ProtestWindow[] = []
  const seen = new Set<string>()
  for (const notice of notices) {
    const window = protestWindowFromNotice(notice)
    if (!window || !wanted.has(disputeKey(window.wr))) continue
    const key = `${disputeKey(window.wr)}|${window.deadline}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(window)
  }
  return out
}

function chipTitle(record: DisputeRecord): string {
  if (record.kind === 'filed-protest') return 'Filed protest'
  if (record.kind === 'filed-objection') return 'Filed objection'
  if (record.state === 'ID' && record.source.includes('Adjudication')) return 'Adjudication hearing'
  if (record.state === 'ID') return 'Contested case'
  return 'Open Water Court case'
}

function chipDetail(record: DisputeRecord): string {
  if (record.detail) return record.detail
  if (record.kind === 'filed-protest') {
    if (record.state === 'ID') {
      return 'Idaho Department of Water Resources lists this water right in an active contested case.'
    }
    return 'Nevada Division of Water Resources lists this permit as ready for action, protested.'
  }
  if (record.kind === 'filed-objection') {
    return record.caseNumber
      ? `An objection is filed in subcase ${record.caseNumber}.`
      : 'An objection is filed on this water right.'
  }
  if (record.state === 'ID') {
    const caseNumber = record.caseNumber || 'the listed subcase'
    return `Subcase ${caseNumber} is open in an Idaho water adjudication.`
  }
  const caseNumber = record.caseNumber || 'the listed case'
  return `Case ${caseNumber} is open at the Montana Water Court. The court opens these cases for a filed objection, a DNRC issue remark, or both.`
}

function windowDetail(window: ProtestWindow): string {
  return `Deadline to file an objection: ${formatCalendarDate(window.deadline)}. This is the time the agency published for filing an objection.`
}

const KIND_ORDER: DisputeChipKind[] = ['filed-objection', 'filed-protest', 'court-case', 'protest-window']

export function disputeChips(records: readonly DisputeRecord[], windows: readonly ProtestWindow[]): DisputeChip[] {
  const chips: DisputeChip[] = []
  for (const record of records) {
    chips.push({
      kind: record.kind,
      title: chipTitle(record),
      detail: chipDetail(record),
      url: record.url,
      source: record.source,
    })
  }
  for (const window of windows) {
    chips.push({
      kind: 'protest-window',
      title: 'Protest window',
      detail: windowDetail(window),
      url: window.url,
      source: window.source,
    })
  }
  return chips.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
}

export function disputeLinkLabel(kind: DisputeChipKind): string {
  if (kind === 'filed-protest') return 'Permit record'
  if (kind === 'protest-window') return 'Notice'
  if (kind === 'court-case' || kind === 'filed-objection') return 'Docket'
  return 'Official record'
}

/** Montana scanned files are the water-right file, so the link name says so. */
export function disputeLinkLabelFor(chip: DisputeChip): string {
  if (chip.kind === 'court-case' && chip.source.includes('DNRC')) return 'Scanned water right file'
  if (chip.source.includes('Idaho Department of Water Resources')) return 'Official record'
  return disputeLinkLabel(chip.kind)
}

export function appendDisputeChips(host: HTMLElement, chips: readonly DisputeChip[]): void {
  if (!chips.length) return
  const block = document.createElement('div')
  block.className = 'dispute-marks'
  const shown = chips.slice(0, DISPUTE_CHIP_LIMIT)
  for (const chip of shown) {
    const row = document.createElement('p')
    row.className = `dispute-chip dispute-chip-${chip.kind}`
    row.dataset.kind = chip.kind
    const title = document.createElement('strong')
    title.textContent = chip.title
    row.append(title)
    const detail = document.createElement('span')
    detail.className = 'dispute-detail'
    detail.textContent = chip.detail
    row.append(detail)
    if (chip.url) {
      const link = document.createElement('a')
      link.href = chip.url
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = disputeLinkLabelFor(chip)
      row.append(link)
    }
    if (chip.source) {
      const source = document.createElement('span')
      source.className = 'fine'
      source.textContent = chip.source
      row.append(source)
    }
    block.append(row)
  }
  if (chips.length > shown.length) {
    const more = document.createElement('p')
    more.className = 'fine'
    more.dataset.kind = 'more'
    more.textContent = `${chips.length - shown.length} more dispute records on this place.`
    block.append(more)
  }
  host.append(block)
}
