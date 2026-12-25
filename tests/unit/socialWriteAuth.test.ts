// Posts, comments, profiles and reactions against the real API route handlers and a real SQLite database.
// Nothing is mocked: every request goes through the same code the app runs. Sessions are minted by the
// same function the sign-in route uses, so a request is "signed in" exactly like in production.
import { describe, expect, test, beforeAll } from 'bun:test'
import { createClient } from '@libsql/client'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'

const dbFile = `/tmp/socialpay-social-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
process.env.TURSO_DATABASE_URL = `file:${dbFile}`
process.env.TURSO_AUTH_TOKEN = 'test-token-not-a-secret'
process.env.CHAT_SESSION_SECRET = 'unit-test-session-secret-0123456789'

const A = privateKeyToAccount(generatePrivateKey())
const B = privateKeyToAccount(generatePrivateKey())
const E = privateKeyToAccount(generatePrivateKey()) // only used for the rate limit test
const lc = (a: string) => a.toLowerCase()

type Handlers = {
  posts: typeof import('../../app/api/posts/route')
  react: typeof import('../../app/api/posts/react/route')
  comments: typeof import('../../app/api/comments/route')
  profiles: typeof import('../../app/api/profiles/route')
  follows: typeof import('../../app/api/follows/route')
  sess: typeof import('../../lib/session')
  turso: typeof import('../../lib/turso')
}
let h: Handlers
let tokenA = ''
let tokenB = ''
let tokenE = ''

const req = (path: string, method: string, token?: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

type PostJson = { id: string; authorAddress: string; content: string; likeCount: number; repostCount: number; commentCount: number; likes: string[]; reposts: string[] }
const feed = async (): Promise<PostJson[]> => ((await (await h.posts.GET(req('/api/posts', 'GET'))).json()) as { posts: PostJson[] }).posts
const post = async (id: string) => (await feed()).find((p) => p.id === id)
let n = 0
const nextId = (p: string) => `${p}${Date.now().toString(36)}${++n}`

beforeAll(async () => {
  h = {
    posts: await import('../../app/api/posts/route'),
    react: await import('../../app/api/posts/react/route'),
    comments: await import('../../app/api/comments/route'),
    profiles: await import('../../app/api/profiles/route'),
    follows: await import('../../app/api/follows/route'),
    sess: await import('../../lib/session'),
    turso: await import('../../lib/turso'),
  }
  h.turso.resetTursoForTests()
  tokenA = h.sess.mintSession(A.address)!.token
  tokenB = h.sess.mintSession(B.address)!.token
  tokenE = h.sess.mintSession(E.address)!.token
})

describe('no session: 401', () => {
  const forged = 'v1.eyJhIjoiMHgwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAxIiwiZSI6OTk5OTk5OTk5OTk5OTl9.not-a-real-signature'

  test('every write is refused without a session, and nothing is saved', async () => {
    const id = nextId('anon')
    const body = { id, authorAddress: A.address, content: 'hello', postId: id, address: A.address }
    for (const token of [undefined, forged]) {
      expect((await h.posts.POST(req('/api/posts', 'POST', token, body))).status).toBe(401)
      expect((await h.posts.DELETE(req(`/api/posts?id=${id}`, 'DELETE', token))).status).toBe(401)
      expect((await h.comments.POST(req('/api/comments', 'POST', token, body))).status).toBe(401)
      expect((await h.profiles.POST(req('/api/profiles', 'POST', token, body))).status).toBe(401)
      expect((await h.react.POST(req('/api/posts/react', 'POST', token, { postId: id, kind: 'like', on: true }))).status).toBe(401)
    }
    expect(await post(id)).toBeUndefined()
  })

  test('reading the feed stays public', async () => {
    expect((await h.posts.GET(req('/api/posts', 'GET'))).status).toBe(200)
    expect((await h.comments.GET(req('/api/comments', 'GET'))).status).toBe(200)
    expect((await h.profiles.GET(req('/api/profiles', 'GET'))).status).toBe(200)
  })
})

describe('the author is the session wallet', () => {
  test('an address in the body is never trusted', async () => {
    const id = nextId('own')
    // Claiming to be B while signed in as A is refused, and nothing is saved.
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, authorAddress: B.address, content: 'fake' }))).status).toBe(403)
    expect(await post(id)).toBeUndefined()
    // Without any address, or with your own, the post is saved under the session wallet.
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'mine' }))).status).toBe(200)
    expect((await post(id))?.authorAddress).toBe(lc(A.address))
  })

  test('likes, reposts and counts sent by the browser are ignored', async () => {
    const id = nextId('cnt')
    const res = await h.posts.POST(req('/api/posts', 'POST', tokenA, {
      id, content: 'counts', likeCount: 999, repostCount: 999, commentCount: 999, likes: [B.address, 'nobody'], reposts: [B.address],
    }))
    expect(res.status).toBe(200)
    const p = await post(id)
    expect(p?.likeCount).toBe(0)
    expect(p?.repostCount).toBe(0)
    expect(p?.commentCount).toBe(0)
    expect(p?.likes).toEqual([])
  })

  test('a comment is saved under the session wallet and counted by the server', async () => {
    const id = nextId('cp')
    await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'comment on me' }))
    const cid = nextId('c')
    expect((await h.comments.POST(req('/api/comments', 'POST', tokenB, { id: cid, postId: id, authorAddress: A.address, content: 'x' }))).status).toBe(403)
    expect((await h.comments.POST(req('/api/comments', 'POST', tokenB, { id: cid, postId: id, content: 'nice post', commentCount: 50 }))).status).toBe(200)
    const list = (await (await h.comments.GET(req(`/api/comments?postId=${id}`, 'GET'))).json()) as { comments: { id: string; authorAddress: string }[] }
    expect(list.comments.map((c) => [c.id, c.authorAddress])).toEqual([[cid, lc(B.address)]])
    expect((await post(id))?.commentCount).toBe(1)
  })

  test('a comment on a post that does not exist is refused', async () => {
    expect((await h.comments.POST(req('/api/comments', 'POST', tokenB, { postId: 'missingpost1', content: 'hi' }))).status).toBe(404)
  })
})

describe("another user's content: 403", () => {
  test('nobody else can edit or delete your post, even by reusing its id', async () => {
    const id = nextId('priv')
    await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'original' }))
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenB, { id, content: 'hijacked' }))).status).toBe(403)
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenB, { id, authorAddress: B.address, content: 'hijacked' }))).status).toBe(403)
    expect((await h.posts.DELETE(req(`/api/posts?id=${id}`, 'DELETE', tokenB))).status).toBe(403)
    const p = await post(id)
    expect(p?.content).toBe('original')
    expect(p?.authorAddress).toBe(lc(A.address))
  })

  test("nobody else can edit your comment, or write to your profile", async () => {
    const id = nextId('pc')
    await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'host' }))
    const cid = nextId('cm')
    await h.comments.POST(req('/api/comments', 'POST', tokenA, { id: cid, postId: id, content: 'first' }))
    expect((await h.comments.POST(req('/api/comments', 'POST', tokenB, { id: cid, postId: id, content: 'overwritten' }))).status).toBe(403)
    const list = (await (await h.comments.GET(req(`/api/comments?postId=${id}`, 'GET'))).json()) as { comments: { content: string }[] }
    expect(list.comments[0].content).toBe('first')

    expect((await h.profiles.POST(req('/api/profiles', 'POST', tokenB, { address: A.address, username: 'mallory' }))).status).toBe(403)
  })
})

describe('the owner can edit and delete', () => {
  test('edit text, then delete the post and its comments', async () => {
    const id = nextId('edit')
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'v1' }))).status).toBe(200)
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'v2' }))).status).toBe(200)
    const p = await post(id)
    expect(p?.content).toBe('v2')
    expect(p?.authorAddress).toBe(lc(A.address))
    const cid = nextId('cd')
    await h.comments.POST(req('/api/comments', 'POST', tokenB, { id: cid, postId: id, content: 'bye' }))

    expect((await h.posts.DELETE(req(`/api/posts?id=${id}`, 'DELETE', tokenA))).status).toBe(200)
    expect(await post(id)).toBeUndefined()
    const left = (await (await h.comments.GET(req(`/api/comments?postId=${id}`, 'GET'))).json()) as { comments: unknown[] }
    expect(left.comments).toHaveLength(0)
    expect((await h.posts.DELETE(req(`/api/posts?id=${id}`, 'DELETE', tokenA))).status).toBe(404)
  })

  test('the owner sets up their own profile row; counts and name in the body change nothing', async () => {
    const res = await h.profiles.POST(req('/api/profiles', 'POST', tokenA, { address: A.address, username: 'sneaky_name', followerCount: 5000, followingCount: 5000 }))
    expect(res.status).toBe(200)
    const rows = ((await (await h.profiles.GET(req('/api/profiles', 'GET'))).json()) as { profiles: { address: string; username: string; followerCount: number; followingCount: number }[] }).profiles
    const mine = rows.filter((p) => p.address === lc(A.address))
    expect(mine).toHaveLength(1)
    expect(mine[0].followerCount).toBe(0)
    expect(mine[0].followingCount).toBe(0)
    expect(mine[0].username).not.toBe('sneaky_name') // the name only changes through the signed edit (/api/profiles/me)
  })

  test('follower counts come from real follows', async () => {
    expect((await h.follows.POST(req('/api/follows', 'POST', tokenB, { target: A.address, follow: true }))).status).toBe(200)
    const rows = ((await (await h.profiles.GET(req('/api/profiles', 'GET'))).json()) as { profiles: { address: string; followerCount: number }[] }).profiles
    expect(rows.find((p) => p.address === lc(A.address))?.followerCount).toBe(1)
  })
})

describe("liking and reposting other people's posts", () => {
  test("B can like A's post; only B's own like changes; counts are worked out by the server", async () => {
    const id = nextId('like')
    await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'like me' }))

    const liked = await h.react.POST(req('/api/posts/react', 'POST', tokenB, { postId: id, kind: 'like', on: true }))
    expect(liked.status).toBe(200)
    expect(await liked.json()).toMatchObject({ ok: true, likeCount: 1, liked: true })
    let p = await post(id)
    expect(p?.likeCount).toBe(1)
    expect(p?.likes).toEqual([lc(B.address)])

    // Saying it twice does not count twice.
    await h.react.POST(req('/api/posts/react', 'POST', tokenB, { postId: id, kind: 'like', on: true }))
    expect((await post(id))?.likeCount).toBe(1)

    // A taking back a like they never gave does not remove B's like.
    await h.react.POST(req('/api/posts/react', 'POST', tokenA, { postId: id, kind: 'like', on: false }))
    expect((await post(id))?.likes).toEqual([lc(B.address)])

    // A likes too, then B takes theirs back: only A's remains.
    await h.react.POST(req('/api/posts/react', 'POST', tokenA, { postId: id, kind: 'like', on: true }))
    await h.react.POST(req('/api/posts/react', 'POST', tokenB, { postId: id, kind: 'like', on: false }))
    p = await post(id)
    expect(p?.likeCount).toBe(1)
    expect(p?.likes).toEqual([lc(A.address)])
    // The post itself was never touched.
    expect(p?.content).toBe('like me')
    expect(p?.authorAddress).toBe(lc(A.address))
  })

  test('reposts work the same way, and bad requests are refused', async () => {
    const id = nextId('rp')
    await h.posts.POST(req('/api/posts', 'POST', tokenA, { id, content: 'repost me' }))
    const r = await h.react.POST(req('/api/posts/react', 'POST', tokenB, { postId: id, kind: 'repost', on: true }))
    expect(await r.json()).toMatchObject({ repostCount: 1, reposted: true })
    expect((await post(id))?.reposts).toEqual([lc(B.address)])

    // A repost is a post of its own, written by the reposter.
    const rid = nextId('rpost')
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenB, { id: rid, content: 'repost me', repostOf: id }))).status).toBe(200)
    expect((await post(rid))?.authorAddress).toBe(lc(B.address))
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenB, { id: nextId('bad'), content: 'x', repostOf: 'doesnotexist1' }))).status).toBe(400)

    expect((await h.react.POST(req('/api/posts/react', 'POST', tokenB, { postId: id, kind: 'share', on: true }))).status).toBe(400)
    expect((await h.react.POST(req('/api/posts/react', 'POST', tokenB, { postId: id, kind: 'like', on: 'yes' }))).status).toBe(400)
    expect((await h.react.POST(req('/api/posts/react', 'POST', tokenB, { postId: 'missingpost1', kind: 'like', on: true }))).status).toBe(404)
  })
})

describe('input limits and rate limits', () => {
  test('empty, too long and malformed input is refused', async () => {
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id: nextId('l'), content: '   ' }))).status).toBe(400)
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id: nextId('l'), content: 'x'.repeat(501) }))).status).toBe(400)
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id: nextId('l'), content: 'x'.repeat(500) }))).status).toBe(200)
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id: 'bad id!', content: 'hi' }))).status).toBe(400)
    expect((await h.comments.POST(req('/api/comments', 'POST', tokenA, { postId: 'whatever123', content: 'x'.repeat(281) }))).status).toBe(400)
    expect((await h.profiles.POST(req('/api/profiles', 'POST', tokenA, { address: A.address, bio: 'x'.repeat(161) }))).status).toBe(400)
    expect((await h.posts.DELETE(req('/api/posts', 'DELETE', tokenA))).status).toBe(400)
  })

  test('a wallet that writes too fast gets 429, and other wallets are not affected', async () => {
    let limited: Response | null = null
    for (let i = 0; i < 40 && !limited; i++) {
      const r = await h.posts.POST(req('/api/posts', 'POST', tokenE, { id: nextId('rate'), content: `post ${i}` }))
      if (r.status === 429) limited = r
      else expect(r.status).toBe(200)
    }
    expect(limited).not.toBeNull()
    expect(Number(limited!.headers.get('retry-after'))).toBeGreaterThan(0)
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenB, { id: nextId('ok'), content: 'still fine' }))).status).toBe(200)
  })
})

describe('existing data is kept and counted honestly', () => {
  test('old rows with made-up counts and likes are still listed, with true counts', async () => {
    const db = createClient({ url: `file:${dbFile}` })
    await db.execute({
      sql: `INSERT INTO posts (id, author_address, content, created_at, like_count, comment_count, repost_count, likes, reposts) VALUES (?, ?, ?, ?, 500, 500, 500, ?, '[]')`,
      args: ['legacy_post_1', A.address, 'an old post', 1000, JSON.stringify(['junk', B.address, B.address.toLowerCase()])],
    })
    db.close()
    const p = await post('legacy_post_1')
    expect(p?.content).toBe('an old post')
    expect(p?.likeCount).toBe(1)
    expect(p?.commentCount).toBe(0)
    expect(p?.repostCount).toBe(0)
    // The old author (stored with a mixed-case address) is still the owner.
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenB, { id: 'legacy_post_1', content: 'hijack' }))).status).toBe(403)
    expect((await h.posts.POST(req('/api/posts', 'POST', tokenA, { id: 'legacy_post_1', content: 'edited by owner' }))).status).toBe(200)
    expect((await post('legacy_post_1'))?.content).toBe('edited by owner')
  })
})
