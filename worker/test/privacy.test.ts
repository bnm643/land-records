import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const FORBIDDEN = [
  'Moore',
  'Mackay',
  'Alder Creek',
  'Big Lost River',
  'Big Lost',
  'Basin 34',
  'Arco',
  'Butte/Custer',
  'Butte County',
  'Custer County',
  'Idaho Falls',
]

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.wrangler' || entry === 'dist') continue
    const path = join(dir, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) walk(path, files)
    else files.push(path)
  }
  return files
}

describe('privacy check', () => {
  it('keeps forbidden locations out of worker code, docs, and tests', () => {
    const root = join(import.meta.dirname, '..')
    const files = walk(root).filter(path =>
      /\.(ts|md|json|toml|txt)$/.test(path) &&
      !path.endsWith('package-lock.json') &&
      !path.endsWith('privacy.test.ts'),
    )
    const hits: string[] = []
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      for (const term of FORBIDDEN) {
        const pattern = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
        if (pattern.test(text)) hits.push(`${file}: ${term}`)
      }
    }
    expect(hits).toEqual([])
  })
})
