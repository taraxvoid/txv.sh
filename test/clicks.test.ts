import { describe, expect, test } from 'bun:test'
import { countClick, ensureClicks } from '../src/clicks'
import { legacyLinks, testD1 } from './d1'

const counts = (db: ReturnType<typeof testD1>) =>
    Object.fromEntries(
        (
            db.sqlite
                .query('SELECT slug, click_count FROM clicks ORDER BY slug')
                .all() as { slug: string; click_count: number }[]
        ).map((r) => [r.slug, r.click_count]),
    )

describe('clicks', () => {
    test('creates its table on an empty database', async () => {
        const db = testD1()
        await countClick(db, 'cv')
        await countClick(db, 'cv')
        await countClick(db, 'gh')
        expect(counts(db)).toEqual({ cv: 2, gh: 1 })
    })
    test('copies counts from the old links table once', async () => {
        const db = testD1()
        legacyLinks(db.sqlite, { cv: 41, gh: 3 })
        await countClick(db, 'cv')
        expect(counts(db)).toEqual({ cv: 42, gh: 3 })
    })
    test('a new isolate does not copy them again', async () => {
        const db = testD1()
        legacyLinks(db.sqlite, { cv: 41 })
        await countClick(db, 'cv')
        // Same database, fresh isolate: a second handle on the same sqlite.
        const again = { ...db, prepare: db.prepare, batch: db.batch }
        await ensureClicks(again as unknown as D1Database)
        await countClick(again as unknown as D1Database, 'cv')
        expect(counts(db)).toEqual({ cv: 43 })
    })
    test('racing setups copy once', async () => {
        const db = testD1()
        legacyLinks(db.sqlite, { cv: 5 })
        const other = { ...db } as unknown as D1Database
        await Promise.all([ensureClicks(db), ensureClicks(other)])
        expect(counts(db)).toEqual({ cv: 5 })
    })
    test('retries setup after a failure', async () => {
        const db = testD1()
        const batch = db.batch
        let fail = true
        db.batch = (async (stmts: D1PreparedStatement[]) => {
            if (fail) throw new Error('transient')
            return batch(stmts)
        }) as typeof db.batch
        await expect(ensureClicks(db)).rejects.toThrow('transient')
        fail = false
        await countClick(db, 'cv')
        expect(counts(db)).toEqual({ cv: 1 })
    })
})
