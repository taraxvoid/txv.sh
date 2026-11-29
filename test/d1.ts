import { Database } from 'bun:sqlite'

/**
 * Just enough of D1's API (prepare with bind/first/all/run, and batch) for
 * the Worker, over an empty in-memory bun:sqlite database. The Worker creates
 * its own tables, so there is no schema here.
 */
export function testD1(): D1Database & { sqlite: Database } {
    const sqlite = new Database(':memory:')
    const statement = (query: string, params: unknown[]) => {
        const args = params as never[]
        return {
            query,
            args,
            bind: (...next: unknown[]) => statement(query, next),
            first: async (column?: string) => {
                const row = sqlite.query(query).get(...args) as Record<
                    string,
                    unknown
                > | null
                if (!row) return null
                return column ? (row[column] ?? null) : row
            },
            all: async () => ({
                results: sqlite.query(query).all(...args),
                success: true,
            }),
            run: async () => {
                const { changes } = sqlite.query(query).run(...args)
                return { success: true, meta: { changes } }
            },
        }
    }
    return {
        sqlite,
        prepare: (query: string) => statement(query, []),
        // D1 runs a batch as one transaction.
        batch: async (stmts: { query: string; args: never[] }[]) =>
            sqlite.transaction(() =>
                stmts.map((s) => sqlite.query(s.query).run(...s.args)),
            )(),
    } as unknown as D1Database & { sqlite: Database }
}

/** The `links` table from before links moved into the repo, with counts. */
export function legacyLinks(
    sqlite: Database,
    counts: Record<string, number>,
): void {
    sqlite.run(`CREATE TABLE links (
        slug TEXT PRIMARY KEY NOT NULL,
        destination_url TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        click_count INTEGER NOT NULL DEFAULT 0,
        last_clicked_at TEXT
    )`)
    for (const [slug, count] of Object.entries(counts)) {
        sqlite
            .query(
                'INSERT INTO links (slug, destination_url, click_count) VALUES (?, ?, ?)',
            )
            .run(slug, 'https://old.example/', count)
    }
}

/** A D1 that fails every query, for "D1 is down". */
export function downD1(): D1Database {
    const fail = () => {
        throw new Error('D1 is down')
    }
    return { prepare: fail, batch: fail } as unknown as D1Database
}
