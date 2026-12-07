/**
 * txv.sh's short links: slug to https destination. Change them with a PR;
 * merging deploys the Worker with this file bundled. Every link is public
 * once shared, and `/links` lists them all. test/links.test.ts checks each
 * one (slug format, https, no script or route name, not back at txv.sh).
 *
 * Destinations are my content, not MIT (see NOTICE): replace them if you
 * fork this.
 */
export const LINKS: Readonly<Record<string, string>> = {
    linkedin: 'https://linkedin.com/in/taraxvoid',
    profile: 'https://taraxvoid.net',
    github: 'https://github.com/taraxvoid',
    queer: 'https://queeromaha.net',
    resume: 'https://taraxvoid.net/resume',
    soundry: 'https://soundryomaha.org',
    synth: 'https://synthomaha.net',
    blog: 'https://taraxvoid.com/blog',
    coffee: 'https://roastomaha.com',
    cafe: 'https://roastomaha.com',
}

/** The destination for a slug, or undefined (never an inherited key). */
export function linkFor(
    slug: string,
    links: Readonly<Record<string, string>> = LINKS,
): string | undefined {
    return new Map(Object.entries(links)).get(slug)
}
