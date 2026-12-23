export const MAP_EVENT_NAMES = [
  'session_start',
  'search',
  'parcel_click',
  'water_right_click',
  'layer_toggle',
  'map_explore',
] as const

export type MapEventName = (typeof MAP_EVENT_NAMES)[number]

export interface StoredMapEvent {
  ts: number
  event: MapEventName
  sessionId: string
  state: string | null
  layer: string | null
  meta: string | null
  country: string | null
  region: string | null
  asn: number | null
  asOrg: string | null
  referrer: string | null
  uaClass: string
  isBot: boolean
  isOwn: boolean
}

export interface EventStore {
  insert(event: StoredMapEvent): Promise<void>
  listSince(sinceTs: number): Promise<StoredMapEvent[]>
}

interface D1Like {
  prepare(query: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>
      all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>
    }
  }
}

export class MemoryEventStore implements EventStore {
  readonly rows: StoredMapEvent[] = []

  async insert(event: StoredMapEvent): Promise<void> {
    this.rows.push({ ...event })
  }

  async listSince(sinceTs: number): Promise<StoredMapEvent[]> {
    return this.rows.filter(row => row.ts >= sinceTs).map(row => ({ ...row }))
  }
}

export class D1EventStore implements EventStore {
  constructor(private readonly db: D1Like) {}

  async insert(event: StoredMapEvent): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO map_events (
          ts, event, session_id, state, layer, meta, country, region, asn, as_org, referrer, ua_class, is_bot, is_own
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        event.ts,
        event.event,
        event.sessionId,
        event.state,
        event.layer,
        event.meta,
        event.country,
        event.region,
        event.asn,
        event.asOrg,
        event.referrer,
        event.uaClass,
        event.isBot ? 1 : 0,
        event.isOwn ? 1 : 0,
      )
      .run()
  }

  async listSince(sinceTs: number): Promise<StoredMapEvent[]> {
    const result = await this.db
      .prepare(
        `SELECT ts, event, session_id, state, layer, meta, country, region, asn, as_org, referrer, ua_class, is_bot, is_own
         FROM map_events WHERE ts >= ? ORDER BY ts ASC`,
      )
      .bind(sinceTs)
      .all<{
        ts: number
        event: MapEventName
        session_id: string
        state: string | null
        layer: string | null
        meta: string | null
        country: string | null
        region: string | null
        asn: number | null
        as_org: string | null
        referrer: string | null
        ua_class: string
        is_bot: number
        is_own: number
      }>()
    return (result.results || []).map(row => ({
      ts: Number(row.ts),
      event: row.event,
      sessionId: row.session_id,
      state: row.state,
      layer: row.layer,
      meta: row.meta,
      country: row.country,
      region: row.region,
      asn: row.asn == null ? null : Number(row.asn),
      asOrg: row.as_org,
      referrer: row.referrer,
      uaClass: row.ua_class,
      isBot: Number(row.is_bot) === 1,
      isOwn: Number(row.is_own) === 1,
    }))
  }
}

export function storeFromEnv(db: D1Like | undefined): EventStore | null {
  return db ? new D1EventStore(db) : null
}
