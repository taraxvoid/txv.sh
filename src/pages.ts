import { HOST, REPO } from './config'
import { ICON_HREF, LOGO_HTML } from './logo'
import { SCRIPTS, summary } from './scripts'

/**
 * Shown above the script usage. Plain ASCII, one screen. Personal text, not
 * covered by the MIT license (see README); forks should replace it.
 */
const ABOUT = `Tara \\X/ Void
Platform, DevEx and security engineer. Omaha, NE.
CI/CD, supply-chain security and coding-agent guardrails. Founder of
RavenFlight Industries.

  resume    https://taraxvoid.net/resume
  web       https://taraxvoid.com
  github    https://github.com/taraxvoid
  linkedin  https://linkedin.com/in/taraxvoid`

/**
 * Prefix every line with `# ` so the whole body is a shell comment:
 * `curl txv.sh | sh` does nothing instead of running prose.
 */
function asComments(text: string): string {
    return `${text
        .trimEnd()
        .split('\n')
        .map((line) => (line ? `# ${line}` : '#'))
        .join('\n')}\n`
}

/** What `curl txv.sh` prints. */
export function indexText(): string {
    const names = Object.keys(SCRIPTS).sort()
    const width = Math.max(...names.map((n) => n.length))
    const list = names
        .map((n) => `  ${n.padEnd(width)}  ${summary(SCRIPTS[n] ?? '')}`)
        .join('\n')
    return asComments(`${ABOUT}

Links: ${HOST}/links

Setup voidflow for your project (checking attestation):

  Requires gh 2.102.0+ and bun, or mise to fetch whichever is missing:
  - gh: https://cli.github.com (signed in with gh auth login)
  - bun: https://bun.sh
  - mise: https://mise.jdx.dev

  curl -fsSL ${HOST}/verify | sh -s -- voidflow init --kind tool

Check attestation manually:
  curl -fsSL ${HOST}/voidflow -o voidflow.sh
  gh attestation verify voidflow.sh --repo ${REPO} \\
    --source-ref refs/heads/main \\
    --signer-workflow ${REPO}/.github/workflows/ci.yml \\
    --deny-self-hosted-runners
  sh voidflow.sh init --kind tool

All scripts (source: https://github.com/${REPO}/tree/main/sh):
${list}

Checksums: ${HOST}/<name>.sha256`)
}

function sortedLinks(links: Readonly<Record<string, string>>) {
    return Object.entries(links).sort(([a], [b]) => a.localeCompare(b))
}

/** What `curl txv.sh/links` prints: every link, as `#` comments. */
export function linksText(links: Readonly<Record<string, string>>): string {
    const entries = sortedLinks(links)
    if (!entries.length) return asComments(`${HOST}: no links yet`)
    const width = Math.max(...entries.map(([slug]) => slug.length))
    const list = entries
        .map(([slug, to]) => `  ${slug.padEnd(width)}  ${to}`)
        .join('\n')
    return asComments(`${HOST} links (${HOST}/<slug>):\n${list}`)
}

/** `/links` for browsers. */
export function linksHtml(links: Readonly<Record<string, string>>): string {
    // Every interpolated value is escaped.
    const items = sortedLinks(links)
        .map(([slug, to]) => {
            const href = escapeHtml(`https://${HOST}/${slug}`)
            return `  <li><a href="${href}">${escapeHtml(slug)}</a> <span>${escapeHtml(to)}</span></li>`
        })
        .join('\n')
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Links - ${HOST}</title>
<link rel="icon" href="${ICON_HREF}">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0 auto; max-width: 40rem; padding: 1.5rem;
    font: 1rem/1.5 system-ui, sans-serif; }
  .logo { display: block; block-size: 2.5rem; max-inline-size: 100%;
    color: light-dark(#6d28d9, #d4c8ff); }
  ul { list-style: none; padding: 0; }
  li { padding: 0.25rem 0; overflow-wrap: anywhere; }
  span { opacity: 0.7; font-size: 0.875rem; margin-left: 0.5rem; }
</style>
</head>
<body>
<main>
  ${LOGO_HTML}
  <h1>Links</h1>
  <ul>
${items}
  </ul>
</main>
</body>
</html>
`
}

/**
 * A 404 that is safe to pipe to sh: `curl -sL txv.sh/typo | sh` prints an
 * error and fails instead of feeding an HTML page to the shell.
 */
export function notFoundText(path: string): string {
    const shown = path.replace(/[^\w./-]/g, '')
    return `echo "${HOST}: nothing at ${shown}; see https://${HOST}/" >&2\nexit 1\n`
}

export function notFoundHtml(homeUrl: string): string {
    const home = escapeHtml(homeUrl)
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="5;url=${home}">
<title>Link not found - ${HOST}</title>
<link rel="icon" href="${ICON_HREF}">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
    font: 1rem/1.5 system-ui, sans-serif; padding: 1.5rem; text-align: center; }
  main { max-width: 28rem; }
  .logo { display: block; block-size: 2.5rem; margin-inline: auto;
    max-inline-size: 100%;
    color: light-dark(#6d28d9, #d4c8ff); }
</style>
</head>
<body>
<main>
  ${LOGO_HTML}
  <h1>No link here</h1>
  <p>This short link doesn't point anywhere. It may have been mistyped or retired.</p>
  <p>Taking you to <a href="${home}">${escapeHtml(new URL(homeUrl).host)}</a> in 5 seconds.</p>
</main>
</body>
</html>
`
}

function escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
