// Turns a failure from the AI provider (Google Gemini) into an honest answer for the user and a safe line for the
// server log. The log line holds only a status and a category, never the provider's message (it can echo request
// details), and the user's message never mentions billing or keys.

export type AiFailureCode = 'ai_unavailable' | 'ai_busy' | 'ai_misconfigured' | 'ai_failed'

export interface AiFailure {
  /** HTTP status sent to the browser. */
  status: number
  code: AiFailureCode
  /** Shown to the user. Plain words. */
  message: string
  /** Written to the server log. Safe: a number and fixed words only. */
  log: string
}

type Category = 'invalid_key' | 'permission' | 'model_not_found' | 'precondition' | 'quota' | 'rate_limit' | 'overloaded' | 'other'

interface ProviderError { status?: unknown; name?: unknown; message?: unknown }

const says = (text: string, re: RegExp) => re.test(text)

function categorise(status: number, text: string): Category {
  if (says(text, /api key not valid|api_key_invalid|api key expired|invalid api key|api key not found/)) return 'invalid_key'
  if (status === 401 || status === 403 || says(text, /permission_denied|unauthenticated/)) return 'permission'
  if (status === 404 || says(text, /models\/[^\s]+ is not found|model .* not found|is not supported for generatecontent/)) return 'model_not_found'
  if (says(text, /failed_precondition|location is not supported|billing/) && status === 400) return 'precondition'
  if (status === 429 || says(text, /resource_exhausted/)) {
    if (says(text, /per ?minute|perminute|rate limit|too many requests/)) return 'rate_limit'
    if (says(text, /quota/)) return 'quota'
    return 'rate_limit'
  }
  if (status === 503 || status === 504 || says(text, /\bunavailable\b|overloaded|deadline_exceeded|timed out|timeout/)) return 'overloaded'
  return 'other'
}

export function classifyAiError(e: unknown): AiFailure {
  const err = (e ?? {}) as ProviderError
  const status = typeof err.status === 'number' ? err.status : 0
  const text = (typeof err.message === 'string' ? err.message : '').slice(0, 2000).toLowerCase()
  const category = categorise(status, text)
  const log = `status=${status || 'none'} category=${category}`

  switch (category) {
    case 'quota':
      // No quota left at the provider: nothing the user or the code can fix.
      return { status: 503, code: 'ai_unavailable', message: 'SocialPay AI is temporarily unavailable. Please try again later.', log }
    case 'invalid_key':
    case 'permission':
    case 'model_not_found':
    case 'precondition':
      return { status: 503, code: 'ai_misconfigured', message: 'SocialPay AI is not set up correctly yet. Please try again later.', log }
    case 'rate_limit':
      return { status: 429, code: 'ai_busy', message: 'SocialPay AI is busy right now. Try again in a moment.', log }
    case 'overloaded':
      return { status: 503, code: 'ai_busy', message: 'SocialPay AI is busy right now. Try again in a moment.', log }
    default:
      return { status: 502, code: 'ai_failed', message: 'SocialPay AI could not answer right now. Try again in a moment.', log }
  }
}
