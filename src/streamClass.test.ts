import { describe, expect, it } from 'vitest'
import { streamDetailRows } from './streamClass'

describe('streamDetailRows', () => {
  it('labels a perennial headwater reach with its stream order', () => {
    const rows = streamDetailRows({ gnis_name: 'Example Creek', ftype: 460, fcode: 46006, hwtype: 0, streamorde: 1, reachcode: '16010201000123' })
    expect(rows).toEqual([
      { label: 'Name', value: 'Example Creek' },
      { label: 'Feature type', value: 'Perennial stream' },
      { label: 'Headwater', value: 'Headwater reach' },
      { label: 'Stream order', value: '1' },
      { label: 'Reach code', value: '16010201000123' },
    ])
  })

  it('labels intermittent and ephemeral streams and skips a missing headwater flag', () => {
    expect(streamDetailRows({ fcode: 46003 }).map(r => r.value)).toEqual(['Unnamed stream', 'Intermittent stream'])
    expect(streamDetailRows({ fcode: 46007, hwtype: null }).map(r => r.value)).toEqual(['Unnamed stream', 'Ephemeral stream'])
    expect(streamDetailRows({ fcode: 46000, hwtype: 1 }).map(r => r.value)).toEqual(['Unnamed stream', 'Stream or river', 'Artificial headwater'])
  })
})
