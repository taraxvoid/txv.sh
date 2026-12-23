# txv.sh

[![CodSpeed](https://img.shields.io/endpoint?url=https://codspeed.io/badge.json)](https://app.codspeed.io/taraxvoid/txv.sh?utm_source=badge)

Short links and attested install scripts for Tara X Void, on a Cloudflare
Worker. Links live in `src/links.ts`; the Worker uses D1 only to count
clicks (the old D1 `links` table is still there, unused).

```sh
curl txv.sh                                  # what's here
curl txv.sh/links                            # every short link
curl -fsSL txv.sh/verify | sh -s -- <name>   # check a script's attestation, then run it
curl -fsSL txv.sh/voidflow | sh -s -- init --kind tool   # set up a new repo
open https://txv.sh/<slug>                   # a short link
```

## Routes

| Path                    | What                                                                  |
| ----------------------- | --------------------------------------------------------------------- |
| `/`                     | Browsers go to taraxvoid.net; `curl` gets a text index                |
| `/links`, `/list`       | Every link: a page for browsers, `#` comments for `curl`              |
| `/<name>`, `/<name>.sh` | `sh/<name>.sh`, as text, with an `x-content-sha256` header            |
| `/<name>.sha256`        | Checksum in `sha256sum -c` format                                     |
| `/<slug>`               | 302 to the link in `src/links.ts` (case-insensitive, trailing `/` ok) |
| `/_health`              | `{ "ok": true }` when D1 answers                                      |

Links and scripts are both served from the bundle, so they keep working if
D1 is down. No link can take a script's or a route's name (tests check).
Unknown paths get an HTML page in a browser, and otherwise a body that fails
loudly if it gets piped to `sh`. The `curl` index is who this is plus script
usage, and like `/links` it's written entirely as `#` comments, so piping it
to `sh` does nothing.

## Scripts and attestations

Each deploy from `main` attests `sh/*.sh` with
[GitHub artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)
before it ships them, and then checks that what's live matches the checkout
and verifies. To check a script yourself:

```sh
curl -fsSL txv.sh/<name> -o <name>.sh
gh attestation verify <name>.sh --repo taraxvoid/txv.sh \
  --source-ref refs/heads/main \
  --signer-workflow taraxvoid/txv.sh/.github/workflows/ci.yml \
  --deny-self-hosted-runners
```

Use `gh` 2.102.0 or newer: older releases match `--signer-workflow` by prefix
and `--source-ref` without case, so they can accept an attestation this
should reject.

`txv.sh/verify` does that for you, then runs the script. It uses `gh` if you
have it, and otherwise `mise x gh`, so [mise](https://mise.jdx.dev) alone is
enough. `gh` needs to be signed in, and `verify` refuses anything older than
2.102.0. `verify` can't check itself, so read it
first (it's short), or verify it by hand once.

`txv.sh/voidflow` runs [voidflow](https://github.com/taraxvoid/voidflow)'s
CLI at the version pinned in `sh/voidflow.sh`. It downloads that tarball from
npm, checks its attestation from voidflow's release workflow, then runs the
same bytes with `bun`, so nothing unchecked runs and nothing is installed. Like
`verify`, it falls back to `mise x` for `bun` and `gh`, and `gh` needs to be
signed in. Renovate bumps the pin (the `customManagers` entry in
`renovate.json` reads the `# renovate:` comment above it), so each voidflow
release is a reviewed PR here.

To add a script, put `sh/<name>.sh` in place (with a `#!/bin/sh` line, then a
`# ` summary line, which `curl txv.sh` lists) and register it in
`src/scripts.ts`. Tests fail if a file isn't registered.

## Links

Links are a slug-to-URL map in `src/links.ts`. Change them with a PR:
tests check each one (https, not back at txv.sh, no script or route name),
and merging deploys them. Every link is public once shared, so there's no
private list: `/links` shows them all.

```sh
bun run links           # click counts from D1, busiest first
bun run links --local   # wrangler dev's database
```

## Analytics

Only for links, never scripts. Each human click (crawlers, link previews,
HTTP clients and `HEAD` requests are skipped):

- adds one to its count in D1's `clicks` table (`bun run links` shows it);
- sends PostHog one anonymous `txv_link_clicked` event: slug, destination
  without its query, referrer host, country and utm tags. It has no person
  profile and no GeoIP, sends no IP or user-agent, and uses a new random id
  for each event;
- tags destinations on `UTM_HOSTS` (taraxvoid.com, taraxvoid.net) with
  `utm_source=txv.sh&utm_medium=shortlink&utm_campaign=<slug>`, so the
  site's own PostHog credits the visit. utm params on the short link
  (`txv.sh/cv?utm_source=meetup`) win over those and are passed to any
  destination.

PostHog stays off until the key is set: `wrangler secret put POSTHOG_KEY`.
Use the same project as taraxvoid.com so you can follow a click through to
the visit.

## Setup

```sh
mise install    # bun, lefthook, shellcheck
bun install
bun run dev
bun run test:push
```

Deploys go from CI on `main` (voidflow's `tool-ci` validates first). They
need `vars.CLOUDFLARE_ACCOUNT_ID` and a `CLOUDFLARE_API_TOKEN` secret in the
`prod` environment that can deploy this Worker and manage the `txv.sh`
custom domain. The Worker creates its `clicks` table through its binding
(`src/clicks.ts`), so CI runs no migrations and the token needs no D1 grant
once the database exists. Only a first deploy to a fresh account needs D1
Edit, for wrangler to create the database; remove it afterwards. Counts from
the old D1 `links` table are copied over once.

## Benchmarks

`bench/app.bench.ts` times the Worker's request handler (redirects, scripts,
the index, `/links` and 404s) and the routing helpers, with D1 stubbed and
PostHog off, so it measures only the Worker's own work.

```sh
bun run bench   # vitest bench, on Node
```

They run under vitest on Node rather than `bun test`, because
[CodSpeed](https://codspeed.io) instruments Node. On each PR and push to
`main`, `.github/workflows/codspeed.yml` runs them in CodSpeed's CPU
simulation and reports any change on the PR.

## Public repo

This repo is public, and that matters most for `sh/`, since people pipe it to
a shell:

- Issues and PRs are welcome. CI on a PR (forks included) only validates. It
  never gets secrets, deploys or attests, so the only way to get an
  attestation is a commit on `main`.
- Please protect `main` (require a PR and the Validate check) so that holds.
- Attestations are signed with Sigstore's public instance, so each one (repo,
  commit, workflow, script digest) is also published to its public
  transparency log.
- Nothing secret lives here: the PostHog key is a Worker secret, the
  Cloudflare token a GitHub secret. Links are public by design.
- Report a security problem with a script privately; see
  [SECURITY.md](SECURITY.md).

## License

Code is [MIT](LICENSE). My content is excluded and all rights reserved: the
`ABOUT` block in `src/pages.ts`, the links in `src/links.ts`, and the
`HOME_URL` and `UTM_HOSTS` values in `wrangler.jsonc`. It identifies a person, so replace it if you fork this. See
[NOTICE](NOTICE), which is separate so `LICENSE` stays the unmodified MIT text
that license scanners recognize.
