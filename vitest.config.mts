// Benchmarks only (`bun run bench`); tests run under `bun test`.
import codspeed from '@codspeed/vitest-plugin'
import { defineConfig, type Plugin } from 'vitest/config'

/**
 * Imports sh/*.sh as text, as wrangler.jsonc's rules and bunfig.toml's
 * loader do, so benchmarks see the exact bytes the Worker serves.
 */
function shAsText(): Plugin {
    return {
        name: 'sh-as-text',
        transform(code, id) {
            if (!id.endsWith('.sh')) return null
            return `export default ${JSON.stringify(code)}`
        },
    }
}

export default defineConfig({
    plugins: [shAsText(), codspeed()],
    test: {
        include: ['bench/**/*.bench.ts'],
    },
})
