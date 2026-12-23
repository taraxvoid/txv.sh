// Benchmarks only (`bun run bench`); tests run under `bun test`.
import { readFile } from 'node:fs/promises'
import codspeed from '@codspeed/vitest-plugin'
import { defineConfig, type Plugin } from 'vitest/config'

/**
 * Imports sh/*.sh as text, as wrangler.jsonc's rules and bunfig.toml's
 * loader do, so benchmarks see the exact bytes the Worker serves.
 */
function shAsText(): Plugin {
    return {
        name: 'sh-as-text',
        async load(id) {
            if (!id.endsWith('.sh')) return null
            const text = await readFile(id, 'utf8')
            return `export default ${JSON.stringify(text)}`
        },
    }
}

export default defineConfig({
    plugins: [shAsText(), codspeed()],
    test: {
        include: ['bench/**/*.bench.ts'],
    },
})
