export type ThemeChoice = 'light' | 'dark'
export const THEME_KEY = 'scouthouse.theme'

const isChoice = (value: unknown): value is ThemeChoice => value === 'light' || value === 'dark'

/** Preferência salva; sem ela, escuro, igual à página de venda (o claro é escolha do usuário no botão). */
export function resolveTheme(stored: string | null, prefersLight: boolean | null): ThemeChoice {
  if (isChoice(stored)) return stored
  void prefersLight
  return 'dark'
}

export function readTheme(): ThemeChoice {
  let stored: string | null = null
  try { stored = localStorage.getItem(THEME_KEY) } catch { /* sem armazenamento */ }
  const prefersLight = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)').matches : null
  return resolveTheme(stored, prefersLight)
}

export function applyTheme(theme: ThemeChoice) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#F5F4F1' : '#181818')
}

export function saveTheme(theme: ThemeChoice) {
  try { localStorage.setItem(THEME_KEY, theme) } catch { /* a preferência vale só nesta sessão */ }
  applyTheme(theme)
}
