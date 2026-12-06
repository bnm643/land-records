/** Owner-name matching used by search in every state.

Lowercase, strip punctuation, and compare with spaces removed, so
"mc bride", "McBride", "MC BRIDE, JANE" and "jane mc bride" all match.
*/
const NON_ALNUM = /[^a-z0-9]+/g

export function ownerKey(text: string): string {
  return text.toLowerCase().replace(NON_ALNUM, '')
}

export function ownerTokens(text: string): string[] {
  return text.toLowerCase().split(NON_ALNUM).filter(token => token.length >= 2)
}

export function ownerMatches(name: string, query: string): boolean {
  const haystack = ownerKey(name)
  const needle = ownerKey(query)
  if (!haystack || !needle) return false
  if (haystack.includes(needle)) return true
  const tokens = ownerTokens(query)
  return tokens.length > 0 && tokens.every(token => haystack.includes(token))
}

/** Two-letter shard ids to load for a statewide owner query. */
export function ownerShardIds(query: string): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  const add = (token: string) => {
    if (token.length < 2) return
    const id = token.slice(0, 2)
    if (seen.has(id)) return
    seen.add(id)
    ids.push(id)
  }
  for (const token of ownerTokens(query)) add(token)
  add(ownerKey(query))
  return ids
}
