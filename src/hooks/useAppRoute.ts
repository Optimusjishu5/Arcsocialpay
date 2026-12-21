'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { createRouter } from '../lib/appRouter'
import type { RouteState } from '../lib/appRoutes'
import type { NavView } from '../types/index'

let router: ReturnType<typeof createRouter> | null = null
const get = () => (router ??= createRouter(window))

/**
 * The open screen, read from the address bar. `navigate` changes the address (and adds a history entry);
 * Back and Forward change it too, and this updates with them.
 */
export function useAppRoute(): { route: RouteState; navigate: (view: NavView, extra?: Record<string, string>, opts?: { replace?: boolean }) => void } {
  const key = useSyncExternalStore(
    (cb) => get().subscribe(cb),
    () => get().getKey(),
    () => '/home',
  )
  const route = useMemo(() => get().parseKey(key), [key])
  useEffect(() => { get().normalize() }, [])
  const navigate = useCallback((view: NavView, extra?: Record<string, string>, opts?: { replace?: boolean }) => get().navigate(view, extra, opts), [])
  return { route, navigate }
}
