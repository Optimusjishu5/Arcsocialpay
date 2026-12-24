// Turns a failure from the AI provider into an honest answer for the user and a safe line for the server log.
// The log line holds only a status and a short code, never the provider's message (it can echo request details).

export interface AiFailure {
  /** HTTP status sent to the browser. */
  status: number
  code: 'ai_unavailable' | 'ai_busy' | 'ai_misconfigured' | 'ai_failed'
  /** Shown to the user. Plain words, no billing or key details. */
  message: string
  /** Written to the server log. Safe: numbers and codes only. */
  log: string
}

interface ProviderError { status?: unknown; code?: unknown; type?: unknown; name?: unknown }

const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 60).replace(/[^\w.-]/g, '') : '')

export function classifyAiError(e: unknown): AiFailure {
  const err = (e ?? {}) as ProviderError
  const status = typeof err.status === 'number' ? err.status : 0
  const code = text(err.code)
  const type = text(err.type)
  const log = `status=${status || 'none'} code=${code || 'none'} type=${type || 'none'} name=${text(err.name) || 'none'}`

  // The provider account has no credit left: nothing the user or the code can fix.
  if (code === 'insufficient_quota' || code === 'credit_balance_exhausted' || type === 'insufficient_quota') {
    return { status: 503, code: 'ai_unavailable', message: 'SocialPay AI is temporarily unavailable. Please try again later.', log }
  }
  // A wrong, revoked or unauthorised key, or a model this key may not use.
  if (status === 401 || status === 403 || status === 404 || code === 'invalid_api_key' || code === 'model_not_found') {
    return { status: 503, code: 'ai_misconfigured', message: 'SocialPay AI is not set up correctly yet. Please try again later.', log }
  }
  if (status === 429) {
    return { status: 429, code: 'ai_busy', message: 'SocialPay AI is busy right now. Try again in a moment.', log }
  }
  return { status: 502, code: 'ai_failed', message: 'SocialPay AI could not answer right now. Try again in a moment.', log }
}
