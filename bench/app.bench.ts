import { describe, test } from 'vitest'
import { handle } from '../src/app'
import { isBotUserAgent } from '../src/bot'
import type { Env } from '../src/config'
import { LINKS } from '../src/links'
import { destinationFor, slugFromPath } from '../src/redirect'

const CHROME =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const HTML = 'text/html,application/xhtml+xml,*/*;q=0.8'
const BROWSER = { accept: HTML, 'user-agent': CHROME }
const CURL = { accept: '*/*', 'user-agent': 'curl/8.7.1' }

/**
 * A D1 that answers instantly: `clicks` already exists and every write
 * succeeds, so a click costs only the Worker's own work.
 */
function stubD1(): D1Database {
    const statement = {
        bind: () => statement,
        first: async () => null,
        all: async () => ({ results: [{ name: 'clicks' }], success: true }),
        run: async () => ({ success: true, meta: { changes: 1 } }),
    }
    return {
        prepare: () => statement,
        batch: async () => [],
    } as unknown as D1Database
}

// No POSTHOG_KEY: capture() returns before any network call.
const env: Env = {
    DB: stubD1(),
    POSTHOG_HOST: 'https://ph.test',
    HOME_URL: 'https://taraxvoid.net/',
    UTM_HOSTS: ['taraxvoid.com', 'taraxvoid.net'],
}

/** One request through the Worker, including the click it records. */
async function serve(path: string, headers: Record<string, string>) {
    const pending: Promise<unknown>[] = []
    const res = await handle(
        new Request(`https://txv.sh${path}`, { headers }),
        env,
        { waitUntil: (p) => pending.push(p) },
    )
    await Promise.all(pending)
    return res
}

describe('handle', () => {
    test('redirect', async ({ bench }) => {
        await bench('browser click on a utm host', () =>
            serve('/resume', BROWSER),
        ).run()
        await bench('browser click with utm params', () =>
            serve('/blog?utm_source=meetup&utm_campaign=talk', BROWSER),
        ).run()
        await bench('curl, not counted', () => serve('/github', CURL)).run()
    })

    test('scripts', async ({ bench }) => {
        await bench('script body', () => serve('/voidflow', CURL)).run()
        await bench('script checksum', () =>
            serve('/verify.sha256', CURL),
        ).run()
    })

    test('pages', async ({ bench }) => {
        await bench('index text', () => serve('/', CURL)).run()
        await bench('links html', () => serve('/links', BROWSER)).run()
        await bench('links text', () => serve('/links', CURL)).run()
        await bench('not found html', () => serve('/nope', BROWSER)).run()
        await bench('not found text', () => serve('/nope', CURL)).run()
    })
})

const USER_AGENTS = [
    CHROME,
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'curl/8.7.1',
    'WhatsApp/2.23.20.0',
]

describe('helpers', () => {
    test('isBotUserAgent', async ({ bench }) => {
        await bench('mixed user agents', () => {
            for (const ua of USER_AGENTS) isBotUserAgent(ua)
        }).run()
    })

    test('routing', async ({ bench }) => {
        const incoming = new URLSearchParams('utm_source=meetup&ref=x')
        await bench('slugFromPath', () => {
            for (const slug of Object.keys(LINKS)) slugFromPath(`/${slug}/`)
        }).run()
        await bench('destinationFor', () => {
            for (const [slug, to] of Object.entries(LINKS)) {
                destinationFor(to, slug, incoming, env.UTM_HOSTS)
            }
        }).run()
    })
})
