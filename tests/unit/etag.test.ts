// Polling answers: a changed list is sent in full, an unchanged one costs a bodiless 304.
import { describe, expect, test } from 'bun:test'
import { etagOf, jsonWithEtag } from '../../lib/etag'

const req = (inm?: string) => new Request('https://x.test/api/posts', { headers: inm ? { 'if-none-match': inm } : {} })

describe('jsonWithEtag', () => {
  test('sends the list with an ETag the first time', async () => {
    const res = jsonWithEtag(req(), { posts: [1, 2] })
    expect(res.status).toBe(200)
    expect(res.headers.get('etag')).toBe(etagOf(JSON.stringify({ posts: [1, 2] })))
    expect(res.headers.get('cache-control')).toBe('no-cache')
    expect(await res.json()).toEqual({ posts: [1, 2] })
  })
  test('answers 304 with no body when nothing changed', async () => {
    const tag = etagOf(JSON.stringify({ posts: [1, 2] }))
    const res = jsonWithEtag(req(tag), { posts: [1, 2] })
    expect(res.status).toBe(304)
    expect(await res.text()).toBe('')
  })
  test('sends the new list when it changed', async () => {
    const tag = etagOf(JSON.stringify({ posts: [1] }))
    expect((jsonWithEtag(req(tag), { posts: [1, 2] })).status).toBe(200)
  })
  test('answers about one wallet are marked private and varied by sign-in', () => {
    const res = jsonWithEtag(req(), { conversations: [] }, { privateData: true })
    expect(res.headers.get('cache-control')).toBe('private, no-cache')
    expect(res.headers.get('vary')).toBe('Authorization')
  })
})
