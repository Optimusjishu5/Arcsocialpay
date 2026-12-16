// Feature flags that can be read in the browser.
//
// NEXT_PUBLIC_ARC_SUI_ROUTE
//   off (or unset)  the Arc to Sui route is hidden for everyone. This is the default.
//   testers         the route shows only in browsers that opened the app once with ?suiRoute=1
//   on              the route shows for everyone
//
// "testers" is how the 1 USDC mainnet test is run on the live site before anyone else can see the route.

export type RouteFlag = 'off' | 'testers' | 'on'

export const TESTER_KEY = 'socialpay:suiRoute'

export function parseRouteFlag(raw: string | undefined | null): RouteFlag {
  const v = (raw ?? '').trim().toLowerCase()
  return v === 'on' || v === 'testers' ? v : 'off'
}

/** Pure decision, so it can be tested without a browser. */
export function suiRouteVisible(flag: RouteFlag, optedIn: boolean): boolean {
  if (flag === 'on') return true
  if (flag === 'testers') return optedIn
  return false
}

function optedIn(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const url = new URL(window.location.href)
    const q = url.searchParams.get('suiRoute')
    if (q === '1') window.localStorage.setItem(TESTER_KEY, '1')
    if (q === '0') window.localStorage.removeItem(TESTER_KEY)
    return window.localStorage.getItem(TESTER_KEY) === '1'
  } catch {
    return false
  }
}

export function isSuiRouteEnabled(): boolean {
  return suiRouteVisible(parseRouteFlag(process.env.NEXT_PUBLIC_ARC_SUI_ROUTE), optedIn())
}
