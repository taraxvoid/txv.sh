import { isBotUserAgent } from './bot'
import { countClick } from './clicks'
import type { Env } from './config'
import { LINKS, linkFor } from './links'
import {
    indexText,
    linksHtml,
    linksText,
    notFoundHtml,
    notFoundText,
} from './pages'
import { capture } from './posthog'
import { destinationFor, ROUTES, slugFromPath, UTM_KEYS } from './redirect'
import { SCRIPTS, scriptRoute, sha256 } from './scripts'

type Ctx = Pick<ExecutionContext, 'waitUntil'>
type Links = Readonly<Record<string, string>>

const TEXT = { 'content-type': 'text/plain; charset=utf-8' }
const HTML = { 'content-type': 'text/html; charset=utf-8' }

/** `links` is the bundled set; tests pass their own. */
export async function handle(
    req: Request,
    env: Env,
    ctx: Ctx,
    links: Links = LINKS,
): Promise<Response> {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        return new Response('method not allowed\n', {
            status: 405,
            headers: { ...TEXT, allow: 'GET, HEAD' },
        })
    }
    const url = new URL(req.url)
    const browser = (req.headers.get('accept') ?? '').includes('text/html')

    if (url.pathname === '/') {
        return browser
            ? Response.redirect(env.HOME_URL, 302)
            : new Response(indexText(), { headers: TEXT })
    }
    if (url.pathname === '/_health') return health(env)

    // Links and scripts both come from the bundle, so redirects and scripts
    // keep working if D1 is down: D1 only holds click counts.
    const slug = slugFromPath(url.pathname)
    if (slug && (ROUTES as readonly string[]).includes(slug)) {
        return browser
            ? new Response(linksHtml(links), { headers: HTML })
            : new Response(linksText(links), { headers: TEXT })
    }

    // Scripts are never counted: analytics is for links to pages.
    const script = scriptRoute(url.pathname)
    if (script) {
        const text = SCRIPTS[script.name] ?? ''
        const digest = await sha256(text)
        const body = script.checksum ? `${digest}  ${script.name}.sh\n` : text
        return new Response(body, {
            headers: {
                ...TEXT,
                'cache-control': 'public, max-age=300',
                'x-content-sha256': digest,
                'x-content-type-options': 'nosniff',
            },
        })
    }

    const stored = slug ? linkFor(slug, links) : undefined
    if (!slug || !stored) {
        return browser
            ? new Response(notFoundHtml(env.HOME_URL), {
                  status: 404,
                  headers: HTML,
              })
            : new Response(notFoundText(url.pathname), {
                  status: 404,
                  headers: TEXT,
              })
    }

    const destination = destinationFor(
        stored,
        slug,
        url.searchParams,
        env.UTM_HOSTS,
    )
    if (
        req.method === 'GET' &&
        !isBotUserAgent(req.headers.get('user-agent'))
    ) {
        ctx.waitUntil(recordClick(req, env, slug, destination))
    }
    return Response.redirect(destination.toString(), 302)
}

async function recordClick(
    req: Request,
    env: Env,
    slug: string,
    destination: URL,
): Promise<void> {
    const utm = Object.fromEntries(
        UTM_KEYS.flatMap((key) => {
            const value = destination.searchParams.get(key)
            return value ? [[key, value]] : []
        }),
    )
    await Promise.all([
        countClick(env.DB, slug).catch((err) => {
            console.error('click count failed:', err)
        }),
        capture(env.POSTHOG_KEY, env.POSTHOG_HOST, 'txv_link_clicked', {
            slug,
            destination: destination.origin + destination.pathname,
            referrer_host: referrerHost(req.headers.get('referer')),
            country: req.cf?.country,
            ...utm,
        }),
    ])
}

function referrerHost(referer: string | null): string | undefined {
    if (!referer) return undefined
    try {
        return new URL(referer).host
    } catch {
        return undefined
    }
}

async function health(env: Env): Promise<Response> {
    try {
        await env.DB.prepare('SELECT 1').first()
        return Response.json({ ok: true })
    } catch (err) {
        console.error('health check failed:', err)
        return Response.json({ ok: false }, { status: 500 })
    }
}
