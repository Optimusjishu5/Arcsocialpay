// Provider failures become honest, safe answers: no billing or key details for the user, no messages in the log.
import { describe, expect, test } from 'bun:test'
import { classifyAiError } from '../../src/server/ai/errors'

const SECRET = 'sk-proj-this-must-never-be-logged-0123456789'

describe('classifyAiError', () => {
  test('no credit left at the provider is "temporarily unavailable"', () => {
    for (const e of [
      { status: 429, code: 'insufficient_quota', type: 'insufficient_quota' },
      { status: 429, code: 'credit_balance_exhausted', type: 'insufficient_quota' },
      { status: 429, type: 'insufficient_quota' },
    ]) {
      const f = classifyAiError(e)
      expect(f.status).toBe(503)
      expect(f.code).toBe('ai_unavailable')
      expect(f.message).not.toMatch(/credit|billing|quota|key/i)
    }
  })
  test('a bad or unauthorised key or an unknown model is "not set up correctly"', () => {
    for (const e of [{ status: 401, code: 'invalid_api_key' }, { status: 403 }, { status: 404, code: 'model_not_found' }]) {
      const f = classifyAiError(e)
      expect(f.status).toBe(503)
      expect(f.code).toBe('ai_misconfigured')
    }
  })
  test('an ordinary rate limit says busy and keeps 429', () => {
    const f = classifyAiError({ status: 429, code: 'rate_limit_exceeded' })
    expect(f.status).toBe(429)
    expect(f.code).toBe('ai_busy')
  })
  test('anything else is a generic failure', () => {
    expect(classifyAiError(new Error('boom')).code).toBe('ai_failed')
    expect(classifyAiError(null).status).toBe(502)
    expect(classifyAiError({ status: 500 }).code).toBe('ai_failed')
  })
  test('the log line holds codes only, never the provider message or a key', () => {
    const f = classifyAiError({ status: 401, code: 'invalid_api_key', message: `Incorrect API key provided: ${SECRET}`, name: 'AuthenticationError' })
    expect(f.log).toBe('status=401 code=invalid_api_key type=none name=AuthenticationError')
    expect(f.log).not.toContain(SECRET)
    expect(JSON.stringify(f)).not.toContain(SECRET)
  })
  test('odd values in the error cannot inject text into the log', () => {
    const f = classifyAiError({ status: 500, code: 'x\n[ai] fake line', name: 'A B' })
    expect(f.log).not.toContain('\n')
    expect(f.log).not.toContain(' fake')
  })
})
