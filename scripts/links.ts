#!/usr/bin/env bun
// txv.sh's links live in src/links.ts: change them with a PR. This prints
// each link's click count from D1, busiest first.
//
//   bun run links            remote (production)
//   bun run links --local    `wrangler dev`'s database
//
// Uses your own wrangler login.
import { LINKS, linkFor } from '../src/links'

type Row = { slug: string; click_count: number; last_clicked_at: string | null }

const local = Bun.argv.includes('--local')

/** Rows from `table`, or null when it doesn't exist. */
function counts(table: 'clicks' | 'links'): Row[] | null {
    const proc = Bun.spawnSync(
        [
            'wrangler',
            'd1',
            'execute',
            'txv-sh',
            local ? '--local' : '--remote',
            '--json',
            '--command',
            `SELECT slug, click_count, last_clicked_at FROM ${table}`,
        ],
        { stderr: 'pipe', stdout: 'pipe' },
    )
    const out = proc.stdout.toString()
    if (proc.exitCode === 0) {
        return (JSON.parse(out) as { results: Row[] }[])[0]?.results ?? []
    }
    if (out.includes(`no such table: ${table}`)) return null
    if (proc.stderr.toString().includes(`no such table: ${table}`)) return null
    console.error(proc.stderr.toString() || out)
    return process.exit(1) as never
}

// Until the first counted click creates `clicks`, the counts are still in
// the old `links` table.
const rows = counts('clicks') ?? counts('links') ?? []
const bySlug = new Map(rows.map((r) => [r.slug, r]))
const table = [...new Set([...Object.keys(LINKS), ...bySlug.keys()])]
    .map((slug) => ({
        slug,
        to: linkFor(slug) ?? '(removed)',
        clicks: bySlug.get(slug)?.click_count ?? 0,
        last: bySlug.get(slug)?.last_clicked_at ?? '',
    }))
    .sort((a, b) => b.clicks - a.clicks || a.slug.localeCompare(b.slug))
console.table(table)
