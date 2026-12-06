import { describe, expect, it } from 'vitest'
import { ownerKey, ownerMatches, ownerShardIds, ownerTokens } from './ownerName'
import { OWNER_SEARCH_CAP, filterOwnerHits, ownerShardPaths, searchOwnersStatewide, type OwnerSearchHit } from './statewideOwnerSearch'

describe('ownerName', () => {
  const published = 'MC BRIDE, JANE Q'

  it('strips punctuation and spaces on the key', () => {
    expect(ownerKey(published)).toBe('mcbridejaneq')
    expect(ownerKey('McBride')).toBe('mcbride')
    expect(ownerKey('jane mc-bride')).toBe('janemcbride')
  })

  it('splits tokens on punctuation and spaces', () => {
    expect(ownerTokens('MC BRIDE, JANE Q')).toEqual(['mc', 'bride', 'jane'])
  })

  it('matches collapsed, spaced, reordered, and mixed-case queries', () => {
    expect(ownerMatches(published, 'mcbride')).toBe(true)
    expect(ownerMatches(published, 'mc bride')).toBe(true)
    expect(ownerMatches(published, 'McBride')).toBe(true)
    expect(ownerMatches(published, 'MC BRIDE, JANE')).toBe(true)
    expect(ownerMatches(published, 'jane mcbride')).toBe(true)
    expect(ownerMatches(published, 'jane mc bride')).toBe(true)
  })

  it('does not match an unrelated name', () => {
    expect(ownerMatches(published, 'st cloud')).toBe(false)
    expect(ownerMatches('ST CLOUD CANAL CO', 'mcbride')).toBe(false)
  })

  it('names shard files from the first two letters of each token', () => {
    expect(ownerShardIds('mcbride')).toEqual(['mc'])
    expect(ownerShardIds('jane mc bride')).toEqual(['ja', 'mc', 'br'])
  })
})

describe('statewide owner search', () => {
  const rows: OwnerSearchHit[] = [
    { wr: '99-100', o: 'MC BRIDE, JANE Q', lat: 44, lon: -116, b: '99' },
    { wr: '99-101', o: 'MC BRIDE, JANE Q', lat: 44.1, lon: -116.1, b: '99' },
    { wr: '12-200', o: 'ST CLOUD CANAL CO', lat: 43, lon: -115, b: '12' },
    { wr: '12-201', o: 'CLOUD, SAMUEL', lat: 43.2, lon: -115.2, b: '12' },
  ]

  it('filters a basin index with the same normalizer', () => {
    const hits = filterOwnerHits(rows, 'jane mcbride')
    expect(hits.map(row => row.wr)).toEqual(['99-100', '99-101'])
  })

  it('caps statewide hits and reports when more remain', () => {
    const many: OwnerSearchHit[] = Array.from({ length: OWNER_SEARCH_CAP + 5 }, (_, i) => ({
      wr: `1-${i}`,
      o: 'MC BRIDE, JANE Q',
      lat: 44,
      lon: -116,
      b: '1',
    }))
    const { hits, truncated } = filterOwnerHits(many, 'mcbride', OWNER_SEARCH_CAP)
    expect(hits).toHaveLength(OWNER_SEARCH_CAP)
    expect(truncated).toBe(true)
    const all = filterOwnerHits(many, 'st cloud canal', OWNER_SEARCH_CAP)
    expect(all.hits).toHaveLength(0)
    expect(all.truncated).toBe(false)
  })
})

describe('statewide shard loading', () => {
  it('loads only the shards for the query and returns the cap', async () => {
    const shards: Record<string, OwnerSearchHit[]> = {
      '/data/search/owners/id-p-mc.json': [
        { wr: '99-100', o: 'MC BRIDE, JANE Q', lat: 44, lon: -116, b: '99' },
      ],
      '/data/search/owners/id-p-ja.json': [
        { wr: '99-100', o: 'MC BRIDE, JANE Q', lat: 44, lon: -116, b: '99' },
        { wr: '8-1', o: 'JANSEN CANAL', lat: 44, lon: -116, b: '8' },
      ],
    }
    const requested: string[] = []
    const result = await searchOwnersStatewide('id', 'jane mcbride', async path => {
      requested.push(path)
      return shards[path] || []
    })
    expect(requested.sort()).toEqual(ownerShardPaths('id', 'p', 'jane mcbride').sort())
    expect(result.hits.map(row => row.wr)).toEqual(['99-100'])
    expect(result.truncated).toBe(false)
  })
})
