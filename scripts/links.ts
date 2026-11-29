#!/usr/bin/env bun
// txv.sh's links live in src/links.ts: change them with a PR. This prints
// each link's click count from D1, busiest first.
//
//   bun run links            remote (production)
//   bun run links --local    `wrangler dev`'s database
//
// Uses your own wrangler login.
import { LINKS } from '../src/links'

type Row = { slug: string; click_count: number; last_clicked_at: string | null }

const local = Bun.argv.includes('--local')
const proc = Bun.spawnSync(
    [
        'wrangler',
        'd1',
        'execute',
        'txv-sh',
        local ? '--local' : '--remote',
        '--json',
        '--command',
        'SELECT slug, click_count, last_clicked_at FROM clicks',
    ],
    { stderr: 'pipe', stdout: 'pipe' },
)
const out = proc.stdout.toString()
// Before the first counted click there is no clicks table yet.
const missing = /no such table: clicks/.test(out + proc.stderr.toString())
if (proc.exitCode !== 0 && !missing) {
    console.error(proc.stderr.toString() || out)
    process.exit(1)
}
const rows = missing
    ? []
    : ((JSON.parse(out) as { results: Row[] }[])[0]?.results ?? [])
const bySlug = new Map(rows.map((r) => [r.slug, r]))
const table = [...new Set([...Object.keys(LINKS), ...bySlug.keys()])]
    .map((slug) => ({
        slug,
        to: LINKS[slug] ?? '(removed)',
        clicks: bySlug.get(slug)?.click_count ?? 0,
        last: bySlug.get(slug)?.last_clicked_at ?? '',
    }))
    .sort((a, b) => b.clicks - a.clicks || a.slug.localeCompare(b.slug))
console.table(table)
