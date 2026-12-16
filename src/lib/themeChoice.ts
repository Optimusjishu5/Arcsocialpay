// The theme a person picked. Light is the default for everyone who has not picked one.
// This key is only written when someone switches the theme, so a theme that was merely saved as a default earlier
// never keeps anyone in dark mode.

export type ThemeName = 'light' | 'dark'
export const THEME_CHOICE_KEY = 'socialpay:theme:v2'

export function readThemeChoice(): ThemeName {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(THEME_CHOICE_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function saveThemeChoice(theme: ThemeName) {
  try {
    window.localStorage.setItem(THEME_CHOICE_KEY, theme)
  } catch {
    /* storage can be blocked; the choice then lasts for this visit */
  }
}
