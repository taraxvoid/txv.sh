/**
 * Click counts, the only thing in D1. The Worker creates its table through
 * its own binding, so CI never runs migrations and the deploy token needs no
 * D1 grant (Cloudflare can't scope a REST D1 grant to one database).
 *
 * Every step is idempotent, and two isolates racing through it is fine. A new
 * schema change is a new step here; never edit a shipped one.
 */
const CREATE = `CREATE TABLE IF NOT EXISTS clicks (
    slug TEXT PRIMARY KEY NOT NULL,
    click_count INTEGER NOT NULL DEFAULT 0,
    last_clicked_at TEXT
)`

// Counts from when links lived in D1's `links` table (the old
// migrations/0001_links.sql). Copied once, when `clicks` is created; the old
// table is left in place.
const COPY_LEGACY = `INSERT OR IGNORE INTO clicks (slug, click_count, last_clicked_at)
    SELECT slug, click_count, last_clicked_at FROM links`

const COUNT = `INSERT INTO clicks (slug, click_count, last_clicked_at)
    VALUES (?, 1, datetime('now'))
    ON CONFLICT (slug) DO UPDATE SET
        click_count = click_count + 1,
        last_clicked_at = excluded.last_clicked_at`

const ready = new WeakMap<D1Database, Promise<void>>()

/** Creates `clicks` once per isolate and database; retried after a failure. */
export function ensureClicks(db: D1Database): Promise<void> {
    let setup = ready.get(db)
    if (!setup) {
        setup = createClicks(db).catch((err) => {
            ready.delete(db)
            throw err
        })
        ready.set(db, setup)
    }
    return setup
}

async function createClicks(db: D1Database): Promise<void> {
    const { results } = await db
        .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('clicks', 'links')",
        )
        .all<{ name: string }>()
    const tables = new Set(results.map((r) => r.name))
    if (tables.has('clicks')) return
    const steps = [db.prepare(CREATE)]
    if (tables.has('links')) steps.push(db.prepare(COPY_LEGACY))
    await db.batch(steps)
}

export async function countClick(db: D1Database, slug: string): Promise<void> {
    await ensureClicks(db)
    await db.prepare(COUNT).bind(slug).run()
}
