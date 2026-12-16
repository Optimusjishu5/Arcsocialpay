import { afterEach, describe, expect, test } from 'bun:test'
import { THEME_CHOICE_KEY, readThemeChoice, saveThemeChoice } from '../../src/lib/themeChoice'

const g = globalThis as unknown as { window?: unknown }

function fakeWindow(initial: Record<string, string> = {}) {
  const data = { ...initial }
  g.window = { localStorage: { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v } } }
  return data
}

afterEach(() => { delete g.window })

describe('default theme', () => {
  test('light when nothing was chosen, including on the server', () => {
    expect(readThemeChoice()).toBe('light') // no window at all
    fakeWindow()
    expect(readThemeChoice()).toBe('light')
  })
  test('an old saved dark default does not count; only the explicit choice key does', () => {
    fakeWindow({ 'arc-socialpay-v1': JSON.stringify({ theme: 'dark' }) })
    expect(readThemeChoice()).toBe('light')
  })
  test('dark mode stays on once someone switched to it, and light stays on after switching back', () => {
    const data = fakeWindow()
    saveThemeChoice('dark')
    expect(data[THEME_CHOICE_KEY]).toBe('dark')
    expect(readThemeChoice()).toBe('dark')
    saveThemeChoice('light')
    expect(readThemeChoice()).toBe('light')
  })
  test('blocked storage falls back to light', () => {
    g.window = { localStorage: { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } } }
    expect(readThemeChoice()).toBe('light')
    expect(() => saveThemeChoice('dark')).not.toThrow()
  })
})
