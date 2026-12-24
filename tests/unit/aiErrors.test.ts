// Provider failures become honest, safe answers: no billing or key details for the user, no messages in the log.
import { describe, expect, test } from 'bun:test'
import { classifyAiError } from '../../src/server/ai/errors'

const SECRET = 'AIzaSyThisMustNeverBeLogged0123456789abcd'
const api = (status: number, message: string) => ({ name: 'ApiError', status, message })

describe('classifyAiError (Gemini)', () => {
  test('quota used up is "temporarily unavailable" and never mentions billing or keys', () => {
    for (const e of [
      api(429, '{"error":{"code":429,"message":"You exceeded your current quota, please check your plan and billing details.","status":"RESOURCE_EXHAUSTED"}}'),
      api(429, 'RESOURCE_EXHAUSTED: Quota exceeded for metric generate_content_free_tier_requests, limit: 0'),
    ]) {
      const f = classifyAiError(e)
      expect(f.status).toBe(503)
      expect(f.code).toBe('ai_unavailable')
      expect(f.message).not.toMatch(/credit|billing|quota|key/i)
    }
  })
  test('an invalid, expired or unauthorised key is "not set up correctly"', () => {
    for (const e of [
      api(400, '{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}'),
      api(400, 'API_KEY_INVALID'),
      api(403, 'PERMISSION_DENIED: The caller does not have permission'),
      api(401, 'UNAUTHENTICATED'),
    ]) {
      const f = classifyAiError(e)
      expect(f.status).toBe(503)
      expect(f.code).toBe('ai_misconfigured')
    }
  })
  test('an unknown or unsupported model is "not set up correctly"', () => {
    for (const e of [api(404, 'models/gemini-nope is not found for API version v1beta'), api(404, 'NOT_FOUND')]) {
      expect(classifyAiError(e).code).toBe('ai_misconfigured')
    }
  })
  test('a per-minute rate limit says busy and keeps 429', () => {
    const f = classifyAiError(api(429, 'RESOURCE_EXHAUSTED: Quota exceeded for metric requests per minute'))
    expect(f.status).toBe(429)
    expect(f.code).toBe('ai_busy')
    expect(classifyAiError(api(429, 'Too many requests')).code).toBe('ai_busy')
  })
  test('an overloaded model says busy', () => {
    const f = classifyAiError(api(503, 'UNAVAILABLE: The model is overloaded. Please try again later.'))
    expect(f.status).toBe(503)
    expect(f.code).toBe('ai_busy')
  })
  test('a timeout from the model also says busy', () => {
    const f = classifyAiError(api(504, 'DEADLINE_EXCEEDED: The request timed out.'))
    expect(f.code).toBe('ai_busy')
    expect(f.log).toContain('overloaded')
  })
  test('anything else is a generic failure', () => {
    expect(classifyAiError(new Error('boom')).code).toBe('ai_failed')
    expect(classifyAiError(null).status).toBe(502)
    expect(classifyAiError(api(500, 'INTERNAL')).code).toBe('ai_failed')
    expect(classifyAiError(new Error('fetch failed')).code).toBe('ai_failed')
  })
  test('the log line holds a status and a category only, never the provider message or a key', () => {
    const f = classifyAiError(api(400, `API key not valid: ${SECRET}`))
    expect(f.log).toBe('status=400 category=invalid_key')
    expect(f.log).not.toContain(SECRET)
    expect(JSON.stringify(f)).not.toContain(SECRET)
  })
  test('odd text in the error cannot inject lines into the log', () => {
    const f = classifyAiError(api(500, 'x\n[ai] fake line'))
    expect(f.log).not.toContain('\n')
    expect(f.log).toBe('status=500 category=other')
  })
})
