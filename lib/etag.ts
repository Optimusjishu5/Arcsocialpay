// Polling endpoints answer "nothing changed" with a tiny 304 instead of resending the whole list.
// The browser sends If-None-Match by itself once a response carries an ETag.
import { createHash } from 'node:crypto'

export function etagOf(body: string): string {
  return `W/"${createHash('sha1').update(body).digest('base64url').slice(0, 22)}"`
}

const matches = (header: string | null, tag: string): boolean =>
  !!header && header.split(',').some((t) => t.trim() === tag || t.trim() === '*')

/**
 * JSON response with an ETag. `privateData` marks answers that depend on who is signed in: the browser may
 * keep them but must always ask again, and they are never shared between visitors.
 */
export function jsonWithEtag(req: Request, body: unknown, opts: { privateData?: boolean } = {}): Response {
  const text = JSON.stringify(body)
  const tag = etagOf(text)
  const headers: Record<string, string> = {
    etag: tag,
    'cache-control': opts.privateData ? 'private, no-cache' : 'no-cache',
    ...(opts.privateData ? { vary: 'Authorization' } : {}),
  }
  if (matches(req.headers.get('if-none-match'), tag)) return new Response(null, { status: 304, headers })
  return new Response(text, { status: 200, headers: { ...headers, 'content-type': 'application/json' } })
}
