# CLAUDE.md

txv.sh: short links (`src/links.ts`) and attested install scripts (`sh/`)
on one Cloudflare Worker. D1 holds click counts only. See README.md for routes, analytics and setup.

## Stack

Bun (pinned in `mise.toml`), TypeScript, wrangler, D1. No runtime
dependencies: keep it that way, since this domain serves install scripts.

```fish
bun run test:push   # lint (biome + shellcheck) + check + test
bun run dev
bun run links       # click counts (scripts/links.ts)
bun run bench       # benchmarks (vitest on Node, run by CodSpeed in CI)
```

Hooks come from voidflow's `lefthook/base.yml` (`mise install` for lefthook).
Never bypass them with `--no-verify`.

## Rules that matter

- **Served bytes = attested bytes.** `sh/*.sh` is imported as text (wrangler
  `rules`, bunfig `[loader]`) and never transformed. The attest step stays in
  `.github/workflows/ci.yml`, ahead of the deploy; `sh/verify.sh` pins that
  workflow as the signer. If you move it, update both.
- **New script:** add `sh/<name>.sh` (POSIX sh, `#!/bin/sh`, then a `# `
  summary line) and register it in `src/scripts.ts`. Put the body inside a
  function that the last line calls, so a script that is piped to sh can't
  run half-downloaded.
- **Analytics is for links only.** Scripts are never counted. PostHog events
  stay anonymous (no IP, no user-agent, no person profile). If you add a
  property, add it to README's Analytics section too.
- **Links are bundled.** Add or change one in `src/links.ts`;
  test/links.test.ts checks every entry. Links are public by design.
- **CI never touches D1.** The Worker creates its tables through its binding
  (`src/clicks.ts`), idempotently, so the deploy token needs no D1 grant. A
  schema change is a new step there; never edit a shipped one, and never add
  `migrate-d1` or `wrangler d1 migrations` to CI.
- **The repo is public.** Secrets go in Worker or GitHub secrets.
- **Style.** Biome: 4 spaces, single quotes, no semicolons, 80 columns. Pure
  logic lives in `src/` with a test in `test/`.
- Conventional commits.
