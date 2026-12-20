/** Plain-text What's here / record dossier for clipboard and print. */

export interface DossierRight {
  id: string
  owner?: string
  priority?: string
  cfs?: string
  af?: string
}

export interface DossierLink {
  label: string
  href: string
}

export interface DossierFacts {
  title: string
  place?: string
  owner?: string
  acres?: string
  manager?: string
  rights?: DossierRight[]
  curtailment?: string
  disputes?: string[]
  flood?: string
  soil?: string
  elevation?: string
  hunt?: string
  access?: string
  survey?: string
  links?: DossierLink[]
}

function line(label: string, value: string | undefined): string {
  const text = value?.trim()
  return text ? `${label}: ${text}` : ''
}

function rightLine(right: DossierRight): string {
  const bits = [right.id]
  if (right.owner) bits.push(right.owner)
  if (right.priority) bits.push(`priority ${right.priority}`)
  if (right.cfs) bits.push(`${right.cfs} cfs`)
  if (right.af) bits.push(`${right.af} AF`)
  return bits.join(' · ')
}

/** Field-ready summary. Empty facts are left out. */
export function formatDossierSummary(facts: DossierFacts): string {
  const rows = [
    facts.title.trim() || "What's here",
    line('Place', facts.place),
    line('Owner', facts.owner),
    line('Acres', facts.acres),
    line('Surface manager', facts.manager),
  ]
  if (facts.rights?.length) {
    rows.push('Water rights:')
    for (const right of facts.rights) rows.push(`  ${rightLine(right)}`)
  }
  rows.push(
    line('Curtailment', facts.curtailment),
    facts.disputes?.length ? `Disputes: ${facts.disputes.join('; ')}` : '',
    line('Flood', facts.flood),
    line('Soils', facts.soil),
    line('Elevation', facts.elevation),
    line('Hunt unit', facts.hunt),
    line('Public access', facts.access),
    line('Survey', facts.survey),
  )
  if (facts.links?.length) {
    rows.push('Agency links:')
    for (const link of facts.links) {
      const href = link.href.trim()
      if (!href) continue
      rows.push(`  ${link.label.trim() || 'Record'}: ${href}`)
    }
  }
  return rows.filter(Boolean).join('\n')
}

export interface SpotLike {
  heading: string
  label: string
  detail: string
  href?: string
}

/** Build dossier facts from What's here rows plus optional extras. */
export function dossierFromSpotRows(
  place: string,
  rows: readonly SpotLike[],
  extras: Partial<DossierFacts> = {},
): DossierFacts {
  const facts: DossierFacts = {
    title: extras.title || "What's here",
    place,
    ...extras,
  }
  const rights: DossierRight[] = [...(extras.rights || [])]
  const disputes: string[] = [...(extras.disputes || [])]
  const links: DossierLink[] = [...(extras.links || [])]
  for (const row of rows) {
    if (row.heading === 'Parcel') {
      if (!facts.owner) facts.owner = row.label
      const acres = /([\d,.]+)\s*acres/i.exec(row.detail)
      if (acres && !facts.acres) facts.acres = acres[1]
    } else if (row.heading === 'Land manager' && !facts.manager) {
      facts.manager = row.label
    } else if (row.heading === 'Water') {
      rights.push({
        id: row.label,
        owner: row.detail.includes(' · ') ? row.detail.split(' · ').slice(1).join(' · ') : undefined,
      })
    } else if (row.heading === 'Flood zone' && !facts.flood) {
      facts.flood = [row.label, row.detail].filter(Boolean).join(' · ')
    } else if (row.heading === 'Soils' && !facts.soil) {
      facts.soil = [row.label, row.detail].filter(Boolean).join(' · ')
    } else if (row.heading === 'Hunt unit' && !facts.hunt) {
      facts.hunt = [row.label, row.detail].filter(Boolean).join(' · ')
    } else if (row.heading === 'Public access' && !facts.access) {
      facts.access = [row.label, row.detail].filter(Boolean).join(' · ')
    } else if (row.heading === 'Public land survey' && !facts.survey) {
      facts.survey = row.label
    }
    if (row.href) links.push({ label: row.label, href: row.href })
  }
  if (rights.length) facts.rights = rights
  if (disputes.length) facts.disputes = disputes
  if (links.length) facts.links = links
  return facts
}
