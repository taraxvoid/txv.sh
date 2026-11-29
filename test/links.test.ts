import { describe, expect, test } from 'bun:test'
import { LINKS, linkFor } from '../src/links'
import { linkError, ROUTES } from '../src/redirect'
import { SCRIPTS } from '../src/scripts'

describe('LINKS', () => {
    test('every link can be served', () => {
        const errors = Object.entries(LINKS).flatMap(([slug, to]) => {
            const error = linkError(slug, to, Object.keys(SCRIPTS))
            return error ? [error] : []
        })
        expect(errors).toEqual([])
    })
    test('no script takes a route name', () => {
        for (const route of ROUTES) expect(SCRIPTS[route]).toBeUndefined()
    })
})

describe('linkFor', () => {
    const links = { cv: 'https://taraxvoid.com/resume' }
    test('finds own keys only', () => {
        expect(linkFor('cv', links)).toBe('https://taraxvoid.com/resume')
        expect(linkFor('nope', links)).toBeUndefined()
        expect(linkFor('constructor', links)).toBeUndefined()
        expect(linkFor('hasownproperty', links)).toBeUndefined()
    })
})
